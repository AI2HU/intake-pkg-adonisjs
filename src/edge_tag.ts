import type { TagContract } from 'edge.js/types'

type DrawerLocals = {
  apiPrefix: string
}

export function createIntakeDrawerTag(getLocals: () => DrawerLocals): TagContract {
  return {
    tagName: 'intakeDrawer',
    block: false,
    seekable: true,
    compile(_parser, buffer, token) {
      const { apiPrefix } = getLocals()
      const safePrefix = JSON.stringify(apiPrefix)
      const filename = token.filename
      const line = token.loc.start.line

      buffer.outputRaw(
        `<link rel="stylesheet" href="${apiPrefix}/assets/intake.css?v=17">` +
          `<div id="ai2h-intake-root" data-api-prefix="${apiPrefix.replace(/"/g, '&quot;')}" hidden></div>` +
          `<script>window.__AI2H_INTAKE__={apiPrefix:${safePrefix},csrfToken:`
      )
      buffer.outputExpression(`JSON.stringify(state.csrfToken || '')`, filename, line, false)
      buffer.outputRaw(`}</script><script src="${apiPrefix}/assets/intake.js?v=17" defer></script>`)
    },
  }
}
