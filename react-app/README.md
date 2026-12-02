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

- `npm run dev` - local dev server on http://127.0.0.1:5175 (data in this browser)
- `npm run pa:run` - on its own (it starts the dev server itself; do not run `npm run dev` as well): runs the app in Power Apps against the real SharePoint (helper port 8081; open the link it prints)
- `npm run build` - type check + build into `dist-webpack/` (what `pac code push` uploads)
- `npm test` - the 47 original rule tests on the copies in `src/legacy/`, then the React tests

## Configuration (`.env`, see `.env.example`)

`VITE_DATA_BACKEND=local|sharepoint|sharepoint-json|dataverse` (dataverse: placeholder, see `../docs/DATAVERSE_MIGRATION.md`), `VITE_SHAREPOINT_LIST_PREFIX` (default `HCP_`),
`VITE_DEV_USER_NAME` / `VITE_DEV_USER_EMAIL` for local runs.

## Changing the rules

The rules are the original `rules.js` / `store.js`, copied into `src/legacy/` with a few `REACT:`
edits in `store.js`. Change them there and run `npm test`: it runs the 47 original rule tests
(`tests/legacy/`) against these copies, plus the React tests.

## What to change for an environment (and its lists)

Only two files hold environment values:

| File | What is in it | How to change it |
|---|---|---|
| `power.config.json` | the Power Platform environment ID and the connected lists | **never by hand**: `npx pa app init` (first time in an environment) and `connect-lists.ps1 -Tool pa` write it (or the same with `pac`) |
| `.env` (copy of `.env.example`) | how the data is stored (`VITE_DATA_BACKEND`) and the list names | edit it: `local` for testing, `sharepoint-json` or `sharepoint` in Power Apps |

Steps for an environment:
1. `npx pa auth login` (sign in with your work account).
2. `power.config.json` already holds the environment (the same one as the ABF Tracker). Only for a
   different environment: rename it, then
   `npx pa app init -e <environment-id> -n "Hirata Cleaning Plan" -b ./dist-webpack -a http://localhost:5175`.
   The ID is in make.powerapps.com > gear > Session details.
3. In `.env` set `VITE_DATA_BACKEND=sharepoint-json` (one JSON document) or `sharepoint` (lists).
4. Connect the lists: `..\sharepoint\connect-lists.ps1 -Site <site url> -Mode json -Tool pa` (drop `-Mode json` for lists mode).
5. `npm run build`, then `npx pa app push`.

The list names do not need changing: they are the defaults the SharePoint flow creates; for a test copy next to the real lists, change `VITE_SHAREPOINT_LIST_PREFIX` in `.env`.
