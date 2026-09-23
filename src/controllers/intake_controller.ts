import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { HttpContext } from '@adonisjs/core/http'
import type { IntakeClient } from '../client.ts'
import type { IntakeCategory, IntakeClientContext, IntakeStatus } from '../types.ts'

const ASSET_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
}

const ALLOWED_ASSETS = new Set(['intake.css', 'intake.js'])

const CATEGORIES: readonly IntakeCategory[] = ['feature', 'bug', 'ui']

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

  async list({ request, response }: HttpContext) {
    const status = request.input('intake_status') as IntakeStatus | undefined
    const limit = Number(request.input('limit', 50))
    const offset = Number(request.input('offset', 0))

    const result = await this.#client.listIntakes({
      status,
      limit: Number.isFinite(limit) ? limit : 50,
      offset: Number.isFinite(offset) ? offset : 0,
    })

    return response.ok(result)
  }

  async create({ request, response }: HttpContext) {
    const titleRaw = request.input('title')
    const title = typeof titleRaw === 'string' ? titleRaw.trim() : ''
    const category = String(request.input('category') ?? '').trim()
    const body = String(request.input('body') ?? '').trim()
    const clientContext = parseClientContext(request.input('client_context'))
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
    }

    if (!body || !isCategory(category)) {
      return response.unprocessableEntity({
        error: 'le corps et la catégorie (feature|bug|ui) sont obligatoires',
      })
    }

    const uploaded = request.files('files')

    const files = []
    for (const file of uploaded) {
      if (file.size <= 0 || !file.tmpPath) {
        continue
      }
      const data = await readFile(file.tmpPath)
      files.push({
        data,
        filename: file.clientName || 'screenshot.png',
        contentType: file.headers['content-type'],
      })
    }

    const intake = await this.#client.createIntake({
      title,
      category,
      body,
      labels,
      clientContext,
      files: files.length ? files : undefined,
    })

    return response.created(intake)
  }

  async update({ params, request, response }: HttpContext) {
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

    const intake = await this.#client.updateIntake(intakeId, payload)
    return response.ok(intake)
  }

  async archive({ params, response }: HttpContext) {
    const intakeId = String(params.intakeId || '').trim()
    if (!intakeId) {
      return response.unprocessableEntity({ error: 'intake_id est requis' })
    }

    const intake = await this.#client.archiveIntake(intakeId)
    return response.ok(intake)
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
