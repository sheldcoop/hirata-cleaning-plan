# Moving Hirata Cleaning Plan to Dataverse later

The app is built so the storage can change without touching the screens or the cleaning rules.
Every screen and rule talks to one storage interface, `PlanRepository`
(`react-app/src/repositories/repository.ts`): `load()` and `save()` of the whole plan, plus the
optional `versions()` / `loadVersion()` used by JSON mode. Today there are three implementations:

| `VITE_DATA_BACKEND=` | File | State |
|---|---|---|
| `local` | `local-repository.ts` | ready (this browser, test data) |
| `sharepoint-json` | `sharepoint-json-repository.ts` | ready (one JSON document in `HCP_Document`, last 10 saves kept) |
| `sharepoint` | `sharepoint-lists-repository.ts` | ready (one row per record in 8 lists) |
| `dataverse` | `dataverse-repository.ts` | **placeholder**: selecting it shows a clear "not set up" message |

## What it takes
1. **IT**: a Dataverse-enabled environment and the right licences (Power Apps premium) for the users.
2. **Tables**: one Dataverse table per SharePoint list below, same columns. Keep `app_id` as an
   alternate key and `data_json` (multiple lines of text) holding the full record, exactly as in
   SharePoint lists mode; the other columns are copies for views and reports.
3. **Code**: fill in `dataverse-repository.ts`. Copy `sharepoint-lists-repository.ts` and swap the
   list client for the Dataverse data source (`pac code add-data-source -a dataverse -t <table>`).
   The change detection (revision in the meta row) and "write only changed rows" stay the same.
4. **Move the data**: Settings → General → *Download the plan (JSON)* in the current app, switch
   `.env` to `dataverse`, `npm run build`, `pac code push`, then *Load a plan file*. Nothing else changes.

## Tables (same as the SharePoint lists, `sharepoint/hcp-lists.json`)

- **HCP_Users**: app_id (Text), data_json (Note), name (Text), email (Text), role (Text), active (Boolean)
- **HCP_Tools**: app_id (Text), data_json (Note), name (Text), kind (Text), status (Text), archived (Boolean)
- **HCP_Tasks**: app_id (Text), data_json (Note), tool_id (Text), due_date (Text), status (Text), task_type (Text)
- **HCP_Exceptions**: app_id (Text), data_json (Note), tool_id (Text)
- **HCP_Magazines**: app_id (Text), data_json (Note), name (Text), archived (Boolean)
- **HCP_MagEvents**: app_id (Text), data_json (Note), magazine_id (Text), at (Text)
- **HCP_History**: app_id (Text), data_json (Note), tool_id (Text), action (Text), at (Text), user_id (Text)
- **HCP_Meta**: app_id (Text), data_json (Note), revision (Number)

`HCP_Document` is only for JSON mode and is not needed in Dataverse.
