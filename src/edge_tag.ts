import type { TagContract } from 'edge.js/types'

/** Keep in sync with package.json version — busts browser/CDN cache of drawer assets. */
const ASSET_VERSION = '0.2.0'

type DrawerLocals = {
  apiPrefix: string
  otp: boolean
}

export function createIntakeDrawerTag(getLocals: () => DrawerLocals): TagContract {
  return {
    tagName: 'intakeDrawer',
    block: false,
    seekable: true,
    compile(_parser, buffer, token) {
      const { apiPrefix, otp } = getLocals()
      const safePrefix = JSON.stringify(apiPrefix)
      const filename = token.filename
      const line = token.loc.start.line

      buffer.outputRaw(
        `<link rel="stylesheet" href="${apiPrefix}/assets/intake.css?v=${ASSET_VERSION}">` +
          `<div id="ai2h-intake-root" data-api-prefix="${apiPrefix.replace(/"/g, '&quot;')}" hidden></div>` +
          `<script>window.__AI2H_INTAKE__={apiPrefix:${safePrefix},otp:${otp ? 'true' : 'false'},csrfToken:`
      )
      buffer.outputExpression(`JSON.stringify(state.csrfToken || '')`, filename, line, false)
      buffer.outputRaw(
        `}</script><script src="${apiPrefix}/assets/intake.js?v=${ASSET_VERSION}" defer></script>`
      )
    },
  }
}
