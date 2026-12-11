import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ApplicationService } from '@adonisjs/core/types'
import { IntakeClient } from '../src/client.ts'
import { createIntakeDrawerTag } from '../src/edge_tag.ts'
import { intakeUploadPattern, registerIntakeRoutes } from '../src/routes.ts'
import type { IntakeConfig, IntakeDrawerConfig } from '../src/types.ts'

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'ai2h.intake': IntakeClient
  }
}

export default class IntakeProvider {
  constructor(protected app: ApplicationService) {}

  #resourcesRoot() {
    return join(import.meta.dirname, '..', 'resources')
  }

  /**
   * Resolve edge.js from the host app so tags register on the
   * same singleton Adonis uses for rendering (not a nested copy).
   */
  async #loadHostEdge() {
    const require = createRequire(this.app.makePath('package.json'))
    const edgePath = require.resolve('edge.js')
    const edgeModule = await import(pathToFileURL(edgePath).href)
    return edgeModule.default ?? edgeModule
  }

  register() {
    this.app.container.singleton('ai2h.intake', async () => {
      const config = this.app.config.get<IntakeConfig>('intake')
      return new IntakeClient(config)
    })
  }

  async boot() {
    if (!this.app.usingEdgeJS) {
      return
    }

    const edge = await this.#loadHostEdge()
    const config = this.app.config.get<IntakeConfig>('intake')
    const drawer: IntakeDrawerConfig = {
      mode: config.proxy ? 'proxy' : 'direct',
      apiBase: config.proxy
        ? config.routePrefix
        : `${config.baseUrl}/v1/projects/${encodeURIComponent(config.projectId)}`,
      otp: config.otp,
      shortcut: config.shortcut,
    }

    const resourcesRoot = this.#resourcesRoot()
    edge.registerTag(
      createIntakeDrawerTag(() => ({ assetsPrefix: config.routePrefix, resourcesRoot, drawer }))
    )
  }

  /**
   * Lets the controller stream intake uploads (videos up to 250 MB) to the Intake API:
   * the body parser skips their multipart body instead of buffering it to temp files,
   * so the host's `multipart.limit` does not apply to them.
   */
  #streamUploads(config: IntakeConfig) {
    const multipart = this.app.config.get<{ processManually?: string[] } | undefined>(
      'bodyparser.multipart',
      undefined
    )
    if (!multipart || !Array.isArray(multipart.processManually)) return
    const pattern = intakeUploadPattern(config)
    if (!multipart.processManually.includes(pattern)) multipart.processManually.push(pattern)
  }

  async start() {
    if (this.app.getEnvironment() !== 'web') {
      return
    }

    const router = await this.app.container.make('router')
    const client = await this.app.container.make('ai2h.intake')
    const config = this.app.config.get<IntakeConfig>('intake')
    registerIntakeRoutes(router, client, config, this.#resourcesRoot())
    if (config.proxy) this.#streamUploads(config)
  }
}
