# What to ask IT for (Hirata Cleaning Plan)

The app runs as a **Power Apps code app** and stores its data in **SharePoint lists** on the
SharePoint site the team chooses. Sign-in comes from Power Apps itself: **no Entra app registration, no Microsoft
Graph permissions and no client secrets are needed.**

## 1. Code apps in the environment (needed before go-live)

- Code apps switched on in the target environment
  (Power Platform admin center > Environments > the environment > Settings > Product > Features).
- Maker rights in that environment for whoever publishes the app (`pac code push`).

## 2. Licences

- **Power Apps Premium** (per user, or per app) for **every person who opens the app**,
  including people who only look. Code apps are a premium feature even with SharePoint as the data source.

## 3. SharePoint

- The SharePoint site with the `HCP_*` lists (created once by the site owner with the
  Power Automate flow in `sharepoint/CREATE_LISTS.md`).
- **Edit** rights on the site for app users (the site's Members group). Not Owner.


## 4. Optional

- Outbound HTTPS to the Teams webhook (`*.logic.azure.com` / `*.webhook.office.com`) from Power Apps, if the daily Teams reminder is used.
