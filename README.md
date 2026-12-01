# Hirata Cleaning Plan

Cleaning plan for the Hirata loader tools: which tool is cleaned when, who did it, what was
postponed. A Power Apps code app (React + TypeScript, built with webpack). The plan is stored in
SharePoint (one JSON document or lists); the design keeps a later move to Dataverse simple.

For now only the cleaning plan is shown; PM plan and Magazines are hidden and can be switched on
by an Admin in Settings → General.

## Folders

| Folder | What is in it |
|---|---|
| `react-app/` | The app. This is what is published to Power Apps. |
| `sharepoint/` | Setting up SharePoint once: list definitions, how to create the lists, the connect script. |
| `docs/` | Go-live guide, what to ask IT, the plan for moving to Dataverse. |

## Try it on your PC

Needs Node.js 18 or newer.

```
cd react-app
npm install
npm run dev
```

Open the address it prints. Without a `.env` file the app runs in **local mode**: the plan is
kept in this browser only and you are "Local Admin". Click **Create new plan**, or load your
`hirata_data.json` in Settings → General → *Load a plan file*.

Other commands (in `react-app/`): `npm test` (all tests), `npm run build` (the build that gets published).

## Going live

Follow **[docs/GO_LIVE.md](docs/GO_LIVE.md)**. More: [react-app/README.md](react-app/README.md),
[docs/IT_REQUIREMENTS.md](docs/IT_REQUIREMENTS.md), [sharepoint/CREATE_LISTS.md](sharepoint/CREATE_LISTS.md),
[docs/DATAVERSE_MIGRATION.md](docs/DATAVERSE_MIGRATION.md).
