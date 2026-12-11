# @ai2h/adonisjs-intake

AdonisJS package that embeds the Intake feedback drawer in your app and proxies the Intake API with your project credentials.

## Requirements

- Node.js `>= 24`
- AdonisJS 7 (`@adonisjs/core` ^7)
- Edge.js (for the `@intakeDrawer()` tag)

## Install

```bash
npm install @ai2h/adonisjs-intake
node ace configure @ai2h/adonisjs-intake
```

Configure will:

1. Register the provider in `adonisrc.ts`
2. Create `config/intake.ts`

You still need to set env vars and inject the drawer into your layout (steps below).

## Environment

Add to `.env`:

```env
INTAKE_BASE_URL=https://intake.ai2h.tech
INTAKE_API_KEY=itk_...
INTAKE_PROJECT_ID=your-project-id
```

Declare them in `start/env.ts`:

```ts
INTAKE_BASE_URL: Env.schema.string.optional({ format: 'url', tld: false }),
INTAKE_API_KEY: Env.schema.string.optional(),
INTAKE_PROJECT_ID: Env.schema.string.optional(),
```

All three are optional. Missing values only log a warning; the app still boots. `INTAKE_BASE_URL` defaults to `https://intake.ai2h.tech`. `INTAKE_API_KEY` is only used when `otp: false`.

## Drawer in your layout

Configure cannot patch layouts. Add the tag once, just before `</body>`, on pages that should show Intake:

```edge
<body>
  {{-- ... --}}
  @intakeDrawer()
</body>
```

Example path: `resources/views/components/layout.edge` or `resources/views/layouts/main.edge`.

## Config

`config/intake.ts` (created by configure):

```ts
import env from '#start/env'
import { defineConfig } from '@ai2h/adonisjs-intake'

const intakeConfig = defineConfig({
  baseUrl: env.get('INTAKE_BASE_URL', 'https://intake.ai2h.tech'),
  apiKey: env.get('INTAKE_API_KEY', ''),
  projectId: env.get('INTAKE_PROJECT_ID', ''),
  routePrefix: '/__intake',
  otp: true,
})

export default intakeConfig
```

| Option | Description |
| --- | --- |
| `baseUrl` | Intake API base URL |
| `apiKey` | Project API key (`itk_...`). Ignored when `otp` is `true` |
| `projectId` | Intake project id |
| `routePrefix` | Local proxy + assets prefix (default `/__intake`) |
| `otp` | Owner-only access with email OTP (default `true`) |
| `proxy` | Drawer calls go through this app (default `true`). `false`: the browser calls the Intake API directly (see below) |
| `shortcut` | Key sequence that shows/hides the drawer. Defaults to `'intake'` with OTP; `false` keeps the drawer button always visible |

The provider registers routes under `routePrefix`:

- `GET /__intake/authorization`
- `GET/POST /__intake/intakes`
- `PATCH /__intake/intakes/:intakeId`
- `POST /__intake/intakes/:intakeId/archive`
- `GET /__intake/assets/intake.{js,css}`
- `POST /__intake/browser-auth/{request-otp,verify-otp,exchange,logout}` (OTP mode only)

### Direct mode (`proxy: false`)

The drawer calls `{baseUrl}/v1/projects/{projectId}` from the browser, and only the assets route is registered. It requires `otp: true` (the project API key must stay on the server) and this site's origin in the Intake API's `CORS_ORIGINS`. `otp: false` with `proxy: false` throws at boot.

Mutating drawer requests send `X-CSRF-Token` using the Shield `csrfToken` shared with Edge (or a `<meta name="csrf-token">` if present).

## OTP mode (default)

With `otp: true`:

1. The drawer is **hidden** for every visitor. Type **`intake`** anywhere on the page (outside a text field) to show it; typing it again toggles the drawer.
2. The drawer asks for an email. Intake emails a 6-digit code, but only to emails registered as **project contacts** in Intake (`POST /v1/projects/{id}/contacts`, internal key).
3. Each contact is authorized for a set of intake categories (`feature`, `bug`, `ui`, set with `categories` on the Intake contact). After sign-in the drawer fetches `GET /__intake/authorization` and only offers those categories; with a single category it is preselected and the type step is skipped. Intake rejects other categories and hides intakes of categories the contact cannot access.
4. After the code is verified, the browser keeps a 2-hour session in `localStorage`. The toggle button stays visible while the session is valid. **Déconnexion** ends the session and hides the drawer again.
5. Every `/__intake/intakes*` call must carry that session (`X-Intake-Session` header, sent by the drawer). The proxy forwards it to Intake as `Authorization: Bearer`, and the project API key is **never** used. Requests without a session get **401**, so the proxy cannot be used by anonymous visitors.

Set `otp: false` to restore the previous behavior: drawer always visible, proxy authenticated with `INTAKE_API_KEY`.

## Use the client in your app

```ts
const intake = await app.container.make('ai2h.intake')

await intake.createIntake({
  category: 'bug',
  body: 'Something went wrong on checkout',
  title: 'Checkout error',
})
```

Server-side calls use `INTAKE_API_KEY` unless you pass a browser session: `intake.listIntakes({}, { sessionToken })`.

`intake.getAuthorization({ sessionToken })` returns the categories that session may use (`{ categories, contact }`). With the API key, every category is allowed.

Or import `IntakeClient` / types from `@ai2h/adonisjs-intake`.

## Uploads (screenshots and videos)

The drawer attaches images and videos, up to 250 MB per file (the Intake API's `INTAKE_UPLOAD_MAX_BYTES`). The provider adds `POST {routePrefix}/intakes` to the body parser's `multipart.processManually`, so that request is streamed to the Intake API as it arrives: no temp files, nothing held in memory, and your `multipart.limit` does not apply to it. The proxy caps one request at 1 GB of files (413 above).

If your `config/bodyparser.ts` has no `multipart.processManually` array, or `autoProcess` lists routes, the body parser handles the upload instead: raise `multipart.limit` (e.g. `'1gb'`) for videos, and files then go from its temp files to the API.

A reverse proxy in front of the app must accept large bodies too (nginx `client_max_body_size`, Cloudflare caps 100 MB on Free and Pro plans).

## Checklist

1. `npm install @ai2h/adonisjs-intake`
2. `node ace configure @ai2h/adonisjs-intake`
3. Set `INTAKE_*` in `.env` and `start/env.ts`
4. Add `@intakeDrawer()` before `</body>`
5. Raise `multipart.limit` in `config/bodyparser.ts` for video uploads (see above)
6. Restart the app and open a page that uses your layout

## License

MIT
