import { openAsBlob } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import type { HttpContext } from '@adonisjs/core/http'
import { IntakeApiError, type IntakeClient } from '../client.ts'
import type {
  CreateIntakeInput,
  IntakeCategory,
  IntakeClientContext,
  IntakeRequestAuth,
  IntakeStatus,
} from '../types.ts'

const SESSION_HEADER = 'x-intake-session'

const ASSET_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
}

const ALLOWED_ASSETS = new Set(['intake.css', 'intake.js'])

const CATEGORIES: readonly IntakeCategory[] = ['feature', 'bug', 'ui']

/**
 * Largest intake upload request streamed to the API (several files of up to 250 MB each).
 * Same default as the Astro Node adapter's `bodySizeLimit`.
 */
const MAX_UPLOAD_REQUEST_BYTES = 1024 * 1024 * 1024

class RequestTooLargeError extends Error {}

/** Passes bytes through and fails once more than `limit` went by. */
function limitBytes(limit: number) {
  let seen = 0
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      seen += chunk.length
      if (seen > limit) callback(new RequestTooLargeError())
      else callback(null, chunk)
    },
  })
}

function isCategory(value: string): value is IntakeCategory {
  return (CATEGORIES as readonly string[]).includes(value)
}

function parseClientContext(raw: unknown): IntakeClientContext | undefined {
  if (raw == null || raw === '') return undefined
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as IntakeClientContext
  }
  if (typeof raw !== 'string') return undefined
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as IntakeClientContext
    }
  } catch {
    return undefined
  }
  return undefined
}

export class IntakeController {
  #client: IntakeClient
  #resourcesRoot: string

  constructor(client: IntakeClient, resourcesRoot: string) {
    this.#client = client
    this.#resourcesRoot = resourcesRoot
  }

  /**
   * In OTP mode the browser session is mandatory and the project API key is never used.
   * Returns null after sending a 401 when the session header is missing.
   */
  #auth({ request, response }: HttpContext): IntakeRequestAuth | null {
    if (!this.#client.config.otp) return {}
    const token = String(request.header(SESSION_HEADER) ?? '').trim()
    if (!token) {
      response.unauthorized({ error: 'Session Intake requise' })
      return null
    }
    return { sessionToken: token }
  }

  async #forward<T>(ctx: HttpContext, run: () => Promise<T>): Promise<T | void> {
    try {
      return await run()
    } catch (error) {
      if (error instanceof IntakeApiError && error.statusCode >= 400 && error.statusCode < 500) {
        return ctx.response.status(error.statusCode).send({ error: error.detail })
      }
      throw error
    }
  }

  async requestOtp(ctx: HttpContext) {
    const email = String(ctx.request.input('email') ?? '').trim()
    if (!email) {
      return ctx.response.unprocessableEntity({ error: 'l’email est obligatoire' })
    }
    return this.#forward(ctx, async () => {
      await this.#client.requestOtp(email)
      return ctx.response.ok({ status: 'ok' })
    })
  }

  async verifyOtp(ctx: HttpContext) {
    const email = String(ctx.request.input('email') ?? '').trim()
    const code = String(ctx.request.input('code') ?? '').trim()
    if (!email || !/^\d{6}$/.test(code)) {
      return ctx.response.unprocessableEntity({ error: 'email et code à 6 chiffres obligatoires' })
    }
    return this.#forward(ctx, async () => {
      const session = await this.#client.verifyOtp(email, code)
      return ctx.response.ok(session)
    })
  }

  async exchangeLoginLink(ctx: HttpContext) {
    const token = String(ctx.request.input('token') ?? '').trim()
    if (!token) {
      return ctx.response.unprocessableEntity({ error: 'le lien de connexion est obligatoire' })
    }
    return this.#forward(ctx, async () => {
      const session = await this.#client.exchangeLoginLink(token)
      return ctx.response.ok(session)
    })
  }

  async logout(ctx: HttpContext) {
    const auth = this.#auth(ctx)
    if (!auth) return
    const sessionToken = auth.sessionToken
    if (!sessionToken) {
      return ctx.response.unauthorized({ error: 'Session Intake requise' })
    }
    return this.#forward(ctx, async () => {
      await this.#client.logout(sessionToken)
      return ctx.response.noContent()
    })
  }

  async authorization(ctx: HttpContext) {
    const auth = this.#auth(ctx)
    if (!auth) return
    return this.#forward(ctx, async () => {
      const authorization = await this.#client.getAuthorization(auth)
      return ctx.response.ok(authorization)
    })
  }

  async list(ctx: HttpContext) {
    const { request, response } = ctx
    const auth = this.#auth(ctx)
    if (!auth) return

    const status = request.input('intake_status') as IntakeStatus | undefined
    const limit = Number(request.input('limit', 50))
    const offset = Number(request.input('offset', 0))

    return this.#forward(ctx, async () => {
      const result = await this.#client.listIntakes(
        {
          status,
          limit: Number.isFinite(limit) ? limit : 50,
          offset: Number.isFinite(offset) ? offset : 0,
        },
        auth
      )
      return response.ok(result)
    })
  }

  async create(ctx: HttpContext) {
    const { request, response } = ctx
    const auth = this.#auth(ctx)
    if (!auth) return

    // Files (videos up to 250 MB): the provider has the body parser skip this route, so
    // the body is still unread and goes through as a stream; the API checks the fields.
    const contentType = String(request.header('content-type') ?? '')
    const raw = request.request
    if (contentType.toLowerCase().includes('multipart/form-data') && !raw.readableEnded) {
      return this.#streamCreate(ctx, contentType, auth)
    }

    const titleRaw = request.input('title')
    const title = typeof titleRaw === 'string' ? titleRaw.trim() : ''
    const category = String(request.input('category') ?? '').trim()
    const body = String(request.input('body') ?? '').trim()
    const clientContext = parseClientContext(request.input('client_context'))
    const linkedRaw = request.input('linked_intake_id')
    const linkedIntakeId = typeof linkedRaw === 'string' && linkedRaw.trim() ? linkedRaw.trim() : undefined
    const labelsRaw = request.input('labels')
    let labels: string[] | undefined
    if (typeof labelsRaw === 'string' && labelsRaw.trim()) {
      try {
        const parsed = JSON.parse(labelsRaw)
        if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
          labels = parsed
        }
      } catch {
        labels = undefined
      }
    } else if (Array.isArray(labelsRaw) && labelsRaw.every((item) => typeof item === 'string')) {
      labels = labelsRaw
    }

    if (!body) {
      return response.unprocessableEntity({ error: 'le corps est obligatoire' })
    }
    if (category && !isCategory(category)) {
      return response.unprocessableEntity({ error: 'catégorie invalide (feature|bug|ui)' })
    }

    const uploaded = request.files('files')

    const files: NonNullable<CreateIntakeInput['files']> = []
    for (const file of uploaded) {
      if (file.size <= 0 || !file.tmpPath) {
        continue
      }
      // A blob backed by the temp file: streamed to the API, never loaded in memory.
      const data = await openAsBlob(file.tmpPath, {
        type: file.headers['content-type'] || 'application/octet-stream',
      })
      files.push({
        data,
        filename: file.clientName || 'screenshot.png',
        contentType: file.headers['content-type'],
      })
    }

    return this.#forward(ctx, async () => {
      const intake = await this.#client.createIntake(
        {
          title,
          category: isCategory(category) ? category : undefined,
          body,
          labels,
          linkedIntakeId,
          clientContext,
          files: files.length ? files : undefined,
        },
        auth
      )
      return response.created(intake)
    })
  }

  async #streamCreate(ctx: HttpContext, contentType: string, auth: IntakeRequestAuth) {
    const { request, response } = ctx
    const tooLarge = () =>
      response.status(413).send({ error: 'la demande dépasse 1 Go de fichiers' })

    const declared = Number(request.header('content-length'))
    if (Number.isFinite(declared) && declared > MAX_UPLOAD_REQUEST_BYTES) {
      return tooLarge()
    }

    const limited = request.request.pipe(limitBytes(MAX_UPLOAD_REQUEST_BYTES))
    const body = Readable.toWeb(limited) as unknown as ReadableStream<Uint8Array>
    try {
      return await this.#forward(ctx, async () => {
        const intake = await this.#client.createIntakeFromMultipart(body, contentType, auth)
        return response.created(intake)
      })
    } catch (error) {
      const cause = error instanceof Error ? (error.cause ?? error) : error
      if (cause instanceof RequestTooLargeError || error instanceof RequestTooLargeError) {
        return tooLarge()
      }
      throw error
    }
  }

  async update(ctx: HttpContext) {
    const { params, request, response } = ctx
    const auth = this.#auth(ctx)
    if (!auth) return

    const intakeId = String(params.intakeId || '').trim()
    if (!intakeId) {
      return response.unprocessableEntity({ error: 'intake_id est requis' })
    }

    const bodyRaw = request.input('body')
    const categoryRaw = String(request.input('category', '')).trim()
    const titleRaw = request.input('title')
    const verifiedAtRaw = request.input('verified_at')

    const payload: {
      title?: string
      body?: string
      category?: IntakeCategory
      verifiedAt?: string | null
    } = {}

    if (typeof bodyRaw === 'string') {
      const body = bodyRaw.trim()
      if (!body) {
        return response.unprocessableEntity({ error: 'les détails sont obligatoires' })
      }
      payload.body = body
    }

    if (isCategory(categoryRaw)) {
      payload.category = categoryRaw
    }

    if (typeof titleRaw === 'string' && titleRaw.trim()) {
      payload.title = titleRaw.trim()
    }

    if (verifiedAtRaw !== undefined) {
      if (verifiedAtRaw === null || verifiedAtRaw === '') {
        payload.verifiedAt = null
      } else if (typeof verifiedAtRaw === 'string') {
        payload.verifiedAt = verifiedAtRaw
      } else {
        return response.unprocessableEntity({ error: 'verified_at doit être une date ISO ou null' })
      }
    }

    if (
      payload.body === undefined &&
      payload.category === undefined &&
      payload.title === undefined &&
      payload.verifiedAt === undefined
    ) {
      return response.unprocessableEntity({
        error: 'indiquez des détails, une catégorie et/ou verified_at',
      })
    }

    return this.#forward(ctx, async () => {
      const intake = await this.#client.updateIntake(intakeId, payload, auth)
      return response.ok(intake)
    })
  }

  async archive(ctx: HttpContext) {
    const { params, response } = ctx
    const auth = this.#auth(ctx)
    if (!auth) return

    const intakeId = String(params.intakeId || '').trim()
    if (!intakeId) {
      return response.unprocessableEntity({ error: 'intake_id est requis' })
    }

    return this.#forward(ctx, async () => {
      const intake = await this.#client.archiveIntake(intakeId, auth)
      return response.ok(intake)
    })
  }

  async asset({ params, response }: HttpContext) {
    const name = String(params.name || '')
    if (!ALLOWED_ASSETS.has(name)) {
      return response.notFound({ error: 'Ressource introuvable' })
    }

    const filePath = join(this.#resourcesRoot, 'public', name)
    const contents = await readFile(filePath)
    const contentType = ASSET_TYPES[extname(name)] || 'application/octet-stream'
    response.header('Content-Type', contentType)
    response.header('Cache-Control', 'public, max-age=3600')
    return response.send(contents)
  }
}
