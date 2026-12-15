# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Joseph Mews "Mews One" admin panel: a Vite 7 + React 19 + TypeScript SPA. State in Redux Toolkit (`src/store`), routing with wouter (`src/App.tsx`), UI from Tailwind 4 + shadcn/Radix primitives (`src/components/ui`). Deployed to a preprod EC2 box through GitHub Actions. See `README.md` for routes, env vars and deploy details.

## Commands

```bash
npm ci                 # install (Node 22.12+, see .nvmrc)
npm run dev            # dev server on :5173
npm run check          # tsc --noEmit
npm test               # vitest run (jsdom)
npm run test:deploy    # node:test suite for the deploy script
npm run build          # tsc + vite build -> dist/
```

Run `npm run check`, `npm test` and `npm run test:deploy` before considering a change done. CI runs all three plus the build.

## Architecture notes

- `src/services/*Api.ts` hold per-domain API calls; `src/services/api.ts` re-exports them. `src/lib/apiClient.ts` is the fetch wrapper (base URL, proxy flag, `ApiError`). Endpoint paths live in `src/services/endpoints.ts`.
- Mock mode is driven by `VITE_USE_MOCK_DATA` (`src/services/mockFlags.ts`); mock stores are `src/services/mock*.ts` + `src/data/`. Keep live and mock paths behind the same service function.
- Server state is cached in Redux slices with `src/store/cachePolicy.ts` and `ensure*` thunks; prefer extending a slice over ad-hoc fetching in pages.
- Shared form chrome: `FormSection` and `FormField` in `src/components/admin`. Form screens (e.g. `src/pages/PropertyForm.tsx`) are large; keep validation helpers near the top of the file as they are now.
- WhatsApp agents workspace: pages in `src/pages/whatsapp`, pure logic in `src/lib/whatsapp*.ts` with tests in `src/__tests__/whatsapp*.test.ts`. Put new business rules in `src/lib` so they stay testable without React.

## Environment and security

- All config is `VITE_*` at build time. Add new vars to `.env.example` and `src/vite-env.d.ts`. Never commit `.env` or `.env.local`.
- `index.html` carries a CSP meta tag built from `VITE_CSP_CONNECT_SRC`. Any new browser-fetched origin must be added there, and for preprod, in `deploy-preprod.yml` AND the server's Caddyfile (header and meta intersect). `src/__tests__/cspConfig.test.ts` guards the S3 host.
- `public/media-sw.js` must select the storage origin from the request hostname and fail closed; the deploy test asserts this.

## Repo rules

- LF line endings only (`.gitattributes`). The bash deploy script fails to parse under CRLF.
- Nothing named `scripts/_*` may exist in the tree; the deploy safety test fails otherwise.
- Python report generators (`scripts/*.py`, `docs/**/build_*.py`) write `WhatsApp-*.docx|pdf` to the repo root; those outputs are gitignored. Deps: `scripts/requirements.txt`.
- `vercel.json` and `public/_redirects` are leftovers from earlier hosting; the active deploy is `.github/workflows/deploy-preprod.yml`.
