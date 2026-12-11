import type { HttpRouterService } from '@adonisjs/core/types'
import type { IntakeClient } from './client.ts'
import type { IntakeConfig } from './types.ts'
import { IntakeController } from './controllers/intake_controller.ts'

/** Route pattern of intake creation: its multipart body is streamed, not parsed. */
export function intakeUploadPattern(config: IntakeConfig) {
  return `${config.routePrefix}/intakes`
}

export function registerIntakeRoutes(
  router: HttpRouterService,
  client: IntakeClient,
  config: IntakeConfig,
  resourcesRoot: string
) {
  const controller = new IntakeController(client, resourcesRoot)

  const group = router.group(() => {
    // The drawer's script and styles are served by this app in both modes.
    router.get('/assets/:name', async (ctx) => controller.asset(ctx))

    // Direct mode: the drawer calls the Intake API itself.
    if (!config.proxy) return

    router.get('/authorization', async (ctx) => controller.authorization(ctx))
    router.get('/intakes', async (ctx) => controller.list(ctx))
    router.post('/intakes', async (ctx) => controller.create(ctx))
    router.patch('/intakes/:intakeId', async (ctx) => controller.update(ctx))
    router.post('/intakes/:intakeId/archive', async (ctx) => controller.archive(ctx))

    if (config.otp) {
      router.post('/browser-auth/request-otp', async (ctx) => controller.requestOtp(ctx))
      router.post('/browser-auth/verify-otp', async (ctx) => controller.verifyOtp(ctx))
      router.post('/browser-auth/exchange', async (ctx) => controller.exchangeLoginLink(ctx))
      router.post('/browser-auth/logout', async (ctx) => controller.logout(ctx))
    }
  })

  group.prefix(config.routePrefix)
}
