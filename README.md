# Joseph Mews Admin Panel (Mews One)

Internal admin frontend for **Joseph Mews**: investor operations, properties, developments, enquiries, payments, content, mail, and the WhatsApp agents workspace.

Vite + React SPA styled to the Joseph Mews brand (New Spirit / Sharp Sans, palette `#FCC11D`, `#1D1D1F`, `#FFF5E9`, `#FFFFFF`).

## Stack

- **React 19** + **TypeScript** + **Vite 7**
- **Redux Toolkit** + **react-redux** for app state (`src/store`)
- **Tailwind CSS 4** + shadcn/Radix UI primitives (`src/components/ui`)
- **wouter** for routing (`src/App.tsx`)
- **react-hook-form** + **zod** for forms
- **recharts** for charts, **sonner** for toasts
- **Vitest** + Testing Library + jsdom for unit tests

## Requirements

- Node **22.12+** (see `.nvmrc`; Vite 7 needs `^20.19 || >=22.12`)
- npm (lockfile is `package-lock.json`, use `npm ci`)
- Python 3 only if you run the report/deck generators (see [Report tooling](#report-tooling))

## Getting started

```bash
nvm use                      # or any Node 22.12+
npm ci
cp .env.example .env.local   # then edit VITE_API_BASE_URL etc.
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

### Environment variables

All variables are read at build time (`import.meta.env`). Vite loads `.env`, then `.env.local` on top. Both are gitignored; only `.env.example` is tracked.

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | JM backend origin, no trailing slash. |
| `VITE_CSP_CONNECT_SRC` | Extra `connect-src` hosts for the CSP meta tag in `index.html`. Must include `VITE_API_BASE_URL` and every other host the browser fetches (Land Registry, S3). A mismatch silently blocks API calls. |
| `VITE_USE_API_PROXY` | `true`: browser calls same-origin `/admin` + `/storage` and Vite proxies them to the API (no CORS needed, local dev only). `false`: browser calls the API directly; the backend must allow the dev origin in CORS. Restart `npm run dev` after changing it. |
| `VITE_USE_MOCK_DATA` | `true`: localStorage/JSON mocks, no live HTTP. `false` or unset: live API. |
| `VITE_QIKO_BASE_URL`, `VITE_QIKO_API_KEY`, `VITE_QIKO_TENANT_ID` | Optional Qiko AI client settings (`src/lib/qikoClient.ts`). |

The preprod deploy sets these in `.github/workflows/deploy-preprod.yml`; its `VITE_CSP_CONNECT_SRC` must match the Caddyfile's `connect-src` exactly (the meta tag and the response header intersect).

### Mock mode (no backend)

Run the whole admin panel, including the WhatsApp Agents tab (`/whatsapp`, `/whatsapp/leads`, `/whatsapp/inbox`), against in-browser data. No backend is needed.

Create a gitignored `.env.mock` (once):

```ini
VITE_USE_MOCK_DATA=true
VITE_USE_API_PROXY=true
VITE_API_BASE_URL=http://127.0.0.1:8999
VITE_CSP_CONNECT_SRC=http://127.0.0.1:8999 https://landregistry.data.gov.uk
```

Then start Vite in mock mode:

```bash
npx vite --mode mock
```

Sign in with `admin@josephmews.com` (seed password in `src/data/mock-data.json`). `--mode mock` makes Vite load `.env.mock` on top of `.env`, so no other env file needs editing.

- Admin data (users, properties, investors) persists in `localStorage`. The WhatsApp store (`src/services/mockWhatsApp.ts`) is in memory only: sends, handoff, resume and bookings stick until you reload, then it re-seeds.
- The seed leads cover every inbox state and are owned by the mock users `Ops Admin` and `Alex Agent`, so the inbox "Mine" tab has content for the admin account.
- Scale test: set `VITE_MOCK_WHATSAPP_LEAD_COUNT=2500` in `.env.mock` to add that many synthetic leads (deterministic, with threads; every 97th has 250 messages) and exercise paging, search and filters.
- Every exported function in `src/services/whatsappApi.ts` branches on `USE_MOCK_DATA`; keep new WhatsApp endpoints behind the same branch.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local dev server |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve the production build locally (with the live CSP header) |
| `npm run check` | TypeScript only (`tsc --noEmit`) |
| `npm test` | Run unit tests once (Vitest) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:deploy` | Deployment safety tests for the preprod redeploy script |

## Testing

- Unit tests live in `src/__tests__/*.test.{ts,tsx}` and run in jsdom with `src/__tests__/setup.ts` (stubs env vars, `ResizeObserver`, `scrollIntoView`).
- `.github/deploy/redeploy-admin-preprod.test.mjs` runs the extraction/repoint section of the deploy script against a temp directory with Node's built-in test runner. It also fails if anything named `scripts/_*` exists (scratch files are never shipped) or if `public/media-sw.js` could fall back to production storage.
- CI runs both on every pull request and on pushes to `preprod`.

## Auth

- `/login`: `POST /admin/auth/login`
- `/forgot-password`, `/reset-password`, `/accept-invite`, `/investor/invite`: password and invite flows

Session is stored in Redux (`auth` slice) and persisted under `jm-admin-session`. Roles (`super_admin`, `agent`, `viewer`) gate navigation and actions via `src/permissions/can.ts`.

## Routes

| Area | Paths |
| --- | --- |
| Dashboard | `/` |
| Investors | `/investors`, `/investors/new`, `/investors/invite`, `/investors/:id`, `/data-upload` |
| Properties | `/properties`, `/properties/new`, `/properties/:id`, `/properties/price-history`, `/properties/price-history/:id` |
| Developments | `/developments`, `/developments/new`, `/developments/:id` |
| Enquiries | `/enquiries` |
| Intent signals | `/signals`, `/signals/board` |
| Payments | `/payments` |
| Calculators & assumptions | `/assumptions`, `/calculator`, `/calculator-2`, `/calculator-old`, `/r/:token` (shared recommendation) |
| Content | `/content`, `/content/new`, `/content/:id`, `/content/:id/preview`, `/documents`, `/coming-soon` |
| Mail | `/mail`, `/mail/templates`, `/mail/campaigns`, `/mail/important`, `/mail/sent`, `/mail/drafts`, `/mail/trash` |
| WhatsApp agents | `/whatsapp`, `/whatsapp/leads`, `/whatsapp/leads/:id`, `/whatsapp/campaigns`, `/whatsapp/webinars[/new|/:id]`, `/whatsapp/data`, `/whatsapp/knowledge` (`/whatsapp/worker`, `/whatsapp/delivery`, `/whatsapp/exceptions` redirect to `/whatsapp`; pages kept in `src/pages/whatsapp` but unrouted) |
| Admin | `/users`, `/activity`, `/settings` |

## Project structure

```
assets/                 Brand fonts + logos (source)
public/                 Static files served as-is (favicons, media-sw.js, _redirects)
docs/                   Generated reports, decks and the property upload template
scripts/                Python report/deck generators (+ requirements.txt)
.github/
  workflows/            ci.yml (PR + preprod checks), deploy-preprod.yml
  deploy/               redeploy-admin-preprod.sh + its node:test suite
src/
  components/
    admin/              Shell, tables, headers, form chrome, auth layout
    dashboard/          Dashboard overview widgets
    mail/               Mail workspace
    whatsapp/           WhatsApp agents widgets
    brand/              Logo / mark components
    ui/                 shadcn-style primitives (Button, Input, Select, ...)
  contexts/             Auth, theme, upload progress, workspace mode
  data/                 Mock JSON/TS datasets used when VITE_USE_MOCK_DATA=true
  lib/                  apiClient, qikoClient, formatting, domain helpers
  models/               Domain types
  pages/                Route screens (+ mail/, whatsapp/)
  permissions/          Role checks
  services/             Per-domain API modules; api.ts re-exports; mock* stores
  store/                Redux Toolkit store, slices, cache policy
  __tests__/            Vitest suites + setup
```

## Deploy

**Active pipeline (GitHub Actions):**

- `ci.yml` runs on pull requests and pushes to `preprod`: deploy safety tests, `npm ci`, typecheck, unit tests, build. The uploaded `dist` artifact has no `VITE_*` values baked in and is not deployable.
- `deploy-preprod.yml` runs on pushes to `preprod` (or manually): builds with the preprod environment values, uploads an immutable tarball + SHA-256 to S3, runs `.github/deploy/redeploy-admin-preprod.sh` on the preprod EC2 box via SSM (extracts into `releases/<sha>` and atomically repoints the `current` symlink; Caddy needs no restart), then asserts the served HTML references the new asset hash.

`vercel.json` and `public/_redirects` come from earlier Vercel/Netlify hosting and both rewrite `/storage/*` to the production backend. They are not used by the preprod pipeline.

## Report tooling

`scripts/*.py` and `docs/**/build_*.py` generate the WhatsApp QA reports (`.docx`/`.pdf`), the user-guide and presentation decks (`.pptx`), and the property upload template (`.xlsx`).

```bash
python3 -m pip install -r scripts/requirements.txt
python3 scripts/generate_whatsapp_e2e_issues_docx.py
```

Reports are written to the repo root as `WhatsApp-*.docx|pdf` and are gitignored.

## Conventions

- Line endings are LF everywhere (`.gitattributes`, `.editorconfig`). The deploy shell script breaks under CRLF.
- Never commit `.env` or `.env.local`; add new variables to `.env.example` and `src/vite-env.d.ts`.
- Path alias `@/` maps to `src/`.
- Nothing named `scripts/_*` may be committed (enforced by the deploy tests).

## Branding

Official Joseph Mews assets live under `assets/`: New Spirit Semibold Condensed and Sharp Sans (Book / Bold + italics) fonts, and the white, black and yellow wordmarks. Theme tokens are in `src/index.css`. Login uses the yellow wordmark; the admin sidebar uses the white wordmark and collapses to the mark when closed.

## License

MIT
