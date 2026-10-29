import type { IntakeConfig } from './types.ts'

type DefineConfigInput = {
  baseUrl?: string
  apiKey?: string
  projectId?: string
  routePrefix?: string
  otp?: boolean
}

export function defineConfig(config: DefineConfigInput): IntakeConfig {
  const baseUrl = (config.baseUrl || 'https://intake.ai2h.tech').replace(/\/$/, '')
  const apiKey = config.apiKey ?? ''
  const projectId = config.projectId ?? ''
  const otp = config.otp ?? true

  if (!config.baseUrl) {
    console.warn('[intake] INTAKE_BASE_URL is not set; using https://intake.ai2h.tech')
  }
  if (!otp && !apiKey) {
    console.warn('[intake] INTAKE_API_KEY is not set; Intake API calls will fail until it is configured')
  }
  if (!projectId) {
    console.warn(
      '[intake] INTAKE_PROJECT_ID is not set; Intake API calls will fail until it is configured'
    )
  }

  return {
    baseUrl,
    apiKey,
    projectId,
    routePrefix: config.routePrefix ?? '/__intake',
    otp,
  }
}
