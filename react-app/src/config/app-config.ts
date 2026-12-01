import type { BackendKind } from "../repositories/repository";

export interface AppConfig { appName: string; backend: BackendKind; devUserName: string; devUserEmail: string; listPrefix: string }

const str = (k: string, d = "") => { const v = import.meta.env[k]; return typeof v === "string" && v.trim() ? v.trim() : d; };

export function loadAppConfig(): AppConfig {
  const b = str("VITE_DATA_BACKEND", "local");
  return {
    appName: str("VITE_APP_NAME", "Hirata Cleaning Plan"),
    backend: (["local", "sharepoint", "sharepoint-json", "dataverse"].includes(b) ? b : "local") as BackendKind,
    devUserName: str("VITE_DEV_USER_NAME", "Local Admin"),
    devUserEmail: str("VITE_DEV_USER_EMAIL", "local.admin@example.invalid"),
    /** Replaces "HCP_" in the list names, e.g. to run a test copy next to the real lists. */
    listPrefix: str("VITE_SHAREPOINT_LIST_PREFIX", "HCP_"),
  };
}
