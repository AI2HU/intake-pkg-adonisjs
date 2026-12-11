import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { TagContract } from 'edge.js/types'
import type { IntakeDrawerConfig } from './types.ts'

type DrawerLocals = {
  /** Where the drawer assets are served (the routes prefix, in both modes). */
  assetsPrefix: string
  /** The package's `resources` folder: the asset version is a hash of its drawer files. */
  resourcesRoot: string
  drawer: IntakeDrawerConfig
}

const ASSET_FILES = ['intake.js', 'intake.css']
let versionCache: { stamp: string; version: string } | null = null

/**
 * Busts the browser cache of the drawer assets: a hash of their content, so any new
 * drawer gets a new URL. Hashed again only when the files change.
 */
function assetVersion(resourcesRoot: string) {
  try {
    const paths = ASSET_FILES.map((name) => join(resourcesRoot, 'public', name))
    const stamp = paths
      .map((path) => {
        const stat = statSync(path)
        return `${stat.size}:${stat.mtimeMs}`
      })
      .join('|')
    if (versionCache?.stamp !== stamp) {
      const hash = createHash('sha256')
      for (const path of paths) hash.update(readFileSync(path))
      versionCache = { stamp, version: hash.digest('hex').slice(0, 12) }
    }
    return versionCache.version
  } catch {
    return 'dev'
  }
}

function escapeAttribute(value: string) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

/** JSON safe inside a `<script>` element. */
function scriptJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

export function createIntakeDrawerTag(getLocals: () => DrawerLocals): TagContract {
  return {
    tagName: 'intakeDrawer',
    block: false,
    seekable: true,
    compile(_parser, buffer, token) {
      const { assetsPrefix, resourcesRoot, drawer } = getLocals()
      const version = assetVersion(resourcesRoot)
      const filename = token.filename
      const line = token.loc.start.line
      const assets = escapeAttribute(assetsPrefix)
      // `apiPrefix` is kept for drawer scripts cached from earlier versions.
      const config = scriptJson({ ...drawer, apiPrefix: drawer.apiBase }).slice(0, -1)

      buffer.outputRaw(
        `<link rel="stylesheet" href="${assets}/assets/intake.css?v=${version}">` +
          `<div id="ai2h-intake-root" data-api-prefix="${escapeAttribute(drawer.apiBase)}" hidden></div>` +
          `<script>window.__AI2H_INTAKE__=${config},"csrfToken":`
      )
      buffer.outputExpression(`JSON.stringify(state.csrfToken || '')`, filename, line, false)
      buffer.outputRaw(
        `}</script><script src="${assets}/assets/intake.js?v=${version}" defer></script>`
      )
    },
  }
}
