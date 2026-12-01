import type { AppConfig } from "../config/app-config";
import type { PlanRepository } from "./repository";
import { LocalPlanRepository } from "./local-repository";
import { SharePointJsonRepository } from "./sharepoint-json-repository";
import { SharePointListsRepository } from "./sharepoint-lists-repository";
import { DataversePlanRepository } from "./dataverse-repository";
import { PowerAppsListClient } from "./sharepoint/list-client";

export function createRepository(config: AppConfig): PlanRepository {
  const name = (defaultName: string) => defaultName.replace(/^HCP_/, config.listPrefix);
  switch (config.backend) {
    case "sharepoint": return new SharePointListsRepository(new PowerAppsListClient(), name);
    case "sharepoint-json": return new SharePointJsonRepository(new PowerAppsListClient(), name("HCP_Document"));
    case "dataverse": return new DataversePlanRepository();
    default: return new LocalPlanRepository();
  }
}
