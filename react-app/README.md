# Hirata Cleaning Plan - Power Apps code app

React + TypeScript version of the Hirata Cleaning Plan, built as a Power Apps code app.
Going live: **`../docs/GO_LIVE.md`**.

## How it is put together

| Part | Where | Notes |
|---|---|---|
| Screens | `src/pages/` | Cleaning board, History, Analytics, Settings; PM plan and Magazines are built but hidden until an Admin switches them on (Settings > General > Sections, `sections()` in `App.tsx`). Same layout and stylesheet as the shared-drive version |
| App shell | `src/App.tsx` | tabs, theme, first run, refresh every minute and on focus (R18), daily Teams message |
| Rules | `src/legacy/` | **copies** of the shared-drive app's `config.js`, `rules.js`, `store.js`, `analytics.js`, `xlsx.js`, `icons.js`. `store.js` has small edits marked `REACT:` (user email, no Admin PIN, section switches, exports without hidden sections) |
| File adapter | `src/store/hcp.ts` | the legacy store reads/writes "hirata_data.json"; here that goes to the repository |
| Storage | `src/repositories/` | `sharepoint` (8 lists), `sharepoint-json` (one JSON document, last 10 saves kept), `local` (browser), `dataverse` (placeholder) |
| Sign-in | `src/identity/current-user.ts` | Microsoft account from Power Apps; Admins = users with role Admin, matched by email |
| Styles | `src/styles/hirata.css` | copy of the shared-drive app's `css/app.css` (Light and Dark themes) |

## Scripts

- `npm run dev` - local dev server on http://127.0.0.1:5174 (data in this browser)
- `npm run build` - type check + build into `dist-webpack/` (what `pac code push` uploads)
- `npm test` - the 47 original rule tests on the copies in `src/legacy/`, then the React tests

## Configuration (`.env`, see `.env.example`)

`VITE_DATA_BACKEND=local|sharepoint|sharepoint-json|dataverse` (dataverse: placeholder, see `../docs/DATAVERSE_MIGRATION.md`), `VITE_SHAREPOINT_LIST_PREFIX` (default `HCP_`),
`VITE_DEV_USER_NAME` / `VITE_DEV_USER_EMAIL` for local runs.

## Changing the rules

The rules are the original `rules.js` / `store.js`, copied into `src/legacy/` with a few `REACT:`
edits in `store.js`. Change them there and run `npm test`: it runs the 47 original rule tests
(`tests/legacy/`) against these copies, plus the React tests.
