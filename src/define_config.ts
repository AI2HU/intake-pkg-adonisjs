import type { IntakeConfig } from './types.ts'

type DefineConfigInput = {
  baseUrl: string
  apiKey: string
  projectId: string
  routePrefix?: string
}

export function defineConfig(config: DefineConfigInput): IntakeConfig {
  if (!config.baseUrl) {
    throw new Error('intake.baseUrl est requis (INTAKE_BASE_URL)')
  }
  if (!config.apiKey) {
    throw new Error('intake.apiKey est requis (INTAKE_API_KEY)')
  }
  if (!config.projectId) {
    throw new Error('intake.projectId est requis (INTAKE_PROJECT_ID)')
  }

  return {
    baseUrl: config.baseUrl.replace(/\/$/, ''),
    apiKey: config.apiKey,
    projectId: config.projectId,
    routePrefix: config.routePrefix ?? '/__intake',
  }
}
