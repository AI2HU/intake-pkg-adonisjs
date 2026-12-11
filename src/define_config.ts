import type { IntakeConfig } from './types.ts'

const DEFAULT_BASE_URL = 'https://intake.ai2h.tech'
const DEFAULT_ROUTE_PREFIX = '/__intake'
const DEFAULT_SHORTCUT = 'intake'

type DefineConfigInput = {
  /** Intake API base URL (default `https://intake.ai2h.tech`). */
  baseUrl?: string
  /** Project API key (`itk_...`), used only with `otp: false`. */
  apiKey?: string
  projectId?: string
  /** Proxy routes and drawer assets prefix (default `/__intake`). */
  routePrefix?: string
  /** Owners unlock the drawer with an email OTP (default `true`). */
  otp?: boolean
  /**
   * Serve the Intake API through this app's routes (default `true`). With `false` the drawer
   * calls the Intake API directly: needs `otp: true` and this site's origin in `CORS_ORIGINS`.
   */
  proxy?: boolean
  /**
   * Key sequence that shows/hides the drawer. `false` keeps its button always visible.
   * Defaults to `'intake'` when `otp` is on, `false` otherwise.
   */
  shortcut?: string | false
}

function normalizePrefix(prefix: string | undefined) {
  const value = (prefix ?? DEFAULT_ROUTE_PREFIX).trim().replace(/\/+$/, '')
  if (!value) return DEFAULT_ROUTE_PREFIX
  return value.startsWith('/') ? value : `/${value}`
}

function resolveShortcut(shortcut: DefineConfigInput['shortcut'], otp: boolean) {
  if (shortcut === false) return null
  if (shortcut === undefined) return otp ? DEFAULT_SHORTCUT : null
  const value = shortcut.trim().toLowerCase()
  if (!value) {
    throw new Error('[intake] "shortcut" must be a non-empty string or false')
  }
  return value
}

export function defineConfig(config: DefineConfigInput): IntakeConfig {
  const baseUrl = (config.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')
  const apiKey = config.apiKey ?? ''
  const projectId = config.projectId ?? ''
  const otp = config.otp ?? true
  const proxy = config.proxy ?? true

  if (!otp && !proxy) {
    throw new Error(
      '[intake] "otp: false" requires "proxy: true": the project API key must stay on the server'
    )
  }

  if (!config.baseUrl) {
    console.warn(`[intake] INTAKE_BASE_URL is not set; using ${DEFAULT_BASE_URL}`)
  }
  if (!otp && !apiKey) {
    console.warn('[intake] INTAKE_API_KEY is not set; Intake API calls will fail until it is configured')
  }
  if (!projectId) {
    console.warn(
      '[intake] INTAKE_PROJECT_ID is not set; Intake API calls will fail until it is configured'
    )
  }
  if (!proxy) {
    console.info(
      `[intake] Direct mode: the browser calls ${baseUrl}; add this site origin to its CORS_ORIGINS`
    )
  }

  return {
    baseUrl,
    apiKey,
    projectId,
    routePrefix: normalizePrefix(config.routePrefix),
    otp,
    proxy,
    shortcut: resolveShortcut(config.shortcut, otp),
  }
}
