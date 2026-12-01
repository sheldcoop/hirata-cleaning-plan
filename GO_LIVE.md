# Hirata Cleaning Plan in Power Apps - go-live guide

The Power Apps version lives in `react-app/` (branch `power-apps-migration`). The shared-drive
version (`index.html`, `js/`, `dist/`) stays as it is until the Power Apps version is live.
Step by step, from an empty SharePoint site to people using it. "You" = the site owner / Admin.

---

## 0. Before you start

| What | Who | How to check |
|---|---|---|
| Code apps switched on in the environment | IT | your app appears in make.powerapps.com after `pac code push` (step 4) |
| Power Apps Premium licence for every user | IT | portal.office.com > My account > Subscriptions |
| A SharePoint site you own (can be the ABF-Tracker site) | you | Site > ⚙ > Site contents > + New > List is available |
| On your PC: Node.js, git, pac CLI | you | `node -v`, `git --version`, `pac --version` |

What to send IT: `react-app/IT_REQUIREMENTS.md`.

## 1. Choose how the plan is stored

In `react-app/.env` (copy `react-app/.env.example` the first time):

| `VITE_DATA_BACKEND=` | Stores the plan as | Good for |
|---|---|---|
| `sharepoint` (**recommended**) | 8 lists: people, tools, cleanings, history, … | fast saves, SharePoint views and filters, Power BI |
| `sharepoint-json` | one JSON document (like `hirata_data.json`) in the list `HCP_Document` | simplest set-up; keeps the last 10 saves, restorable in Settings → General |
| `local` | this browser only | trying the app |

## 2. Create the lists (you, once, ~15 min)

Follow `sharepoint/CREATE_LISTS.md` (one Power Automate flow, same as for the ABF Tracker).
Check: Site contents shows the 9 `HCP_…` lists.

## 3. Connect the lists (you, once, ~5 min)

```powershell
cd hirata-cleaning-plan
git pull
cd react-app
npm install
pac auth list                                   # right environment marked with *? If not:
pac auth create --environment <environment-id>
pac code init --environment <environment-id>    # first time only
..\sharepoint\connect-lists.ps1 -Site https://ats.sharepoint.com/sites/<site>
```

## 4. Publish (you, every time the app changes)

```powershell
npm run build
pac code push
```

## 5. Move the plan from the shared drive (you, once)

1. Open the Power Apps app. It shows **Create a new cleaning plan**: click it (this also links your
   Microsoft account to the Admin Khurana).
2. Settings → General → **Load a plan file** → pick `data\hirata_data.json` from the shared drive.
   This brings over all tools, cleanings, PMs, magazines and the whole history.
3. Settings → Users: add each person's **Microsoft email** (e.g. `name@ats.net`). The email links
   their sign-in to their name; operators no longer pick their name from a list.
4. Test with a colleague: complete, postpone, undo; two people at once (the second gets
   "Data was changed by … Please try again").

## 6. Go live

1. Tell everyone to stop using the shared-drive version (so nothing is saved twice).
2. Load the latest `hirata_data.json` once more (step 5.2) if it changed meanwhile.
3. Give access: SharePoint site **Members** (Edit, not Owner) and Power Apps: Apps → Hirata Cleaning Plan → Share.

## What changed compared with the shared-drive version

| Before | Now |
|---|---|
| Data folder on the share, opened in Edge | SharePoint, opened in Power Apps |
| Operators choose their name | The signed-in Microsoft account is used |
| Admin login with name + PIN | Admins are users with role Admin (matched by email); no PIN |
| Backup copy `hirata_data.prev.json` | SharePoint version history; Download the plan in Settings → General |
| Teams reminder | Same, but company network rules inside Power Apps may block it: check with "Send test message" |

All schedule and status rules (R1–R18) are unchanged: the React app runs the same `rules.js` and
`store.js` (see `react-app/README.md`).

## If something goes wrong

| Message | What to do |
|---|---|
| "These SharePoint lists are not connected to the app yet: …" | Run step 3 for the named lists, then step 4. |
| "Data was changed by … Please try again." | Someone saved at the same moment. Do it again: the board has the fresh data. |
| "You are signed in as …, who is not in the list of people" | An Admin adds you with your Microsoft email in Settings → Users. |
| Downloads (CSV/Excel/JSON) do nothing | Power Apps may block downloads in its frame: tell the developer. |
