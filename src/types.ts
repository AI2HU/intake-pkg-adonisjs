export type IntakeCategory = 'feature' | 'bug' | 'ui'

export type IntakeStatus =
  | 'received'
  | 'unclear'
  | 'qualified'
  | 'scoped'
  | 'completed'
  | 'failed'
  | 'archived'

export type ConsoleLogLevel = 'log' | 'info' | 'warn' | 'error' | 'debug'

export type ConsoleLogEntry = {
  level: ConsoleLogLevel
  message: string
  timestamp?: string
}

export type IntakeClientContext = {
  user_agent?: string | null
  page_url?: string | null
  console_logs?: ConsoleLogEntry[]
}

export type IntakeFileRead = {
  intake_file_id: string
  intake_file_url: string
  intake_file_original_filename: string | null
  intake_file_content_type: string | null
}

export type IntakeScopeSummary = {
  scope_id: string
  scope_status: 'open' | 'processing' | 'closed' | string
  scope_pipeline_status: string | null
  scope_pr_url: string | null
}

export type IntakeRead = {
  intake_id: string
  intake_project_id: string
  intake_source: string
  intake_title: string
  intake_body: string
  intake_labels: string[]
  intake_category: IntakeCategory | null
  intake_status: IntakeStatus
  intake_scope_id: string | null
  intake_linked_intake_id: string | null
  intake_bug_pipeline_status: string | null
  intake_pr_url: string | null
  intake_agent_retry_count: number
  /** Agent's closing note: what it did (e.g. Orbiit OS changes) or why it failed. */
  intake_agent_note: string | null
  /** How the person who asked can check the change, step by step. */
  intake_agent_check?: IntakeAgentCheck | null
  intake_verified_at: string | null
  intake_created_at: string
  intake_updated_at: string
  files: IntakeFileRead[]
  client_context?: IntakeClientContext | null
  /** Nested when `intake_scope_id` is set (from list/get intakes). */
  scope: IntakeScopeSummary | null
}

export type IntakeAgentCheckStep = {
  /** Page to open for this step, or "" to stay on the page of the step before. */
  url: string
  action: string
  expect: string
}

export type IntakeAgentCheck = {
  steps: IntakeAgentCheckStep[]
  /** The change shows on the site only once it is published. */
  needs_publish: boolean
}

export type IntakeListResponse = {
  items: IntakeRead[]
  total: number
  limit: number
  offset: number
}

export type IntakeConfig = {
  baseUrl: string
  apiKey: string
  projectId: string
  /** Prefix of the proxy routes and of the drawer assets (normalized, e.g. `/__intake`). */
  routePrefix: string
  /** Owners unlock the drawer with an email OTP; the API key is not used by the proxy. */
  otp: boolean
  /**
   * The drawer goes through this app's routes under `routePrefix` (default). When `false`
   * it calls the Intake API directly: needs `otp: true` and this site's origin in the
   * Intake `CORS_ORIGINS`.
   */
  proxy: boolean
  /** Key sequence that shows/hides the drawer, or `null` to keep its button always visible. */
  shortcut: string | null
}

/** What the `@intakeDrawer()` tag gives the drawer script (`window.__AI2H_INTAKE__`). */
export type IntakeDrawerConfig = {
  mode: 'direct' | 'proxy'
  /** `{baseUrl}/v1/projects/{projectId}` in direct mode, `routePrefix` in proxy mode. */
  apiBase: string
  otp: boolean
  shortcut: string | null
}

/** What the caller may do on the project's intakes (`GET /v1/projects/{id}/authorization`). */
export type IntakeAuthorization = {
  /** Categories the caller may create, list, update and archive. Canonical order: feature, bug, ui. */
  categories: IntakeCategory[]
  /** Contact behind a browser session; `null` for the project API key. */
  contact: { email: string; name: string | null } | null
}

export type IntakeRequestAuth = {
  /** Browser session token (`its_…`). When set, it replaces the project API key. */
  sessionToken?: string
}

export type BrowserSessionCreated = {
  session_token: string
  expires_at: string
  project_id: string
}

export type CreateIntakeInput = {
  title?: string
  /** Usually left out: qualification infers the category. */
  category?: IntakeCategory
  body: string
  labels?: string[]
  linkedIntakeId?: string
  imageUrls?: string[]
  clientContext?: IntakeClientContext
  files?: Array<{
    /** Blob (e.g. `fs.openAsBlob`) to stream a large file instead of loading it. */
    data: Blob | Buffer | Uint8Array
    filename: string
    contentType?: string
  }>
}

export type UpdateIntakeInput = {
  title?: string
  body?: string
  category?: IntakeCategory
  labels?: string[]
  linkedIntakeId?: string | null
  imageUrls?: string[]
  verifiedAt?: string | null
}

export type ListIntakesInput = {
  status?: IntakeStatus
  source?: 'api' | 'github'
  limit?: number
  offset?: number
}
