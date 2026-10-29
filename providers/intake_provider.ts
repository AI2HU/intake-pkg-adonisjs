import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ApplicationService } from '@adonisjs/core/types'
import { IntakeClient } from '../src/client.ts'
import { createIntakeDrawerTag } from '../src/edge_tag.ts'
import { registerIntakeRoutes } from '../src/routes.ts'
import type { IntakeConfig } from '../src/types.ts'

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
    const prefix = config.routePrefix.replace(/\/$/, '') || '/__intake'

    edge.registerTag(
      createIntakeDrawerTag(() => ({
        apiPrefix: prefix,
        otp: config.otp,
      }))
    )
  }

  async start() {
    if (this.app.getEnvironment() !== 'web') {
      return
    }

    const router = await this.app.container.make('router')
    const client = await this.app.container.make('ai2h.intake')
    const config = this.app.config.get<IntakeConfig>('intake')
    registerIntakeRoutes(router, client, config, this.#resourcesRoot())
  }
}
