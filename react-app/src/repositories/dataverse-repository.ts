import type { Plan, PlanRepository } from "./repository";

/**
 * Placeholder for the later move to Dataverse (see docs/DATAVERSE_MIGRATION.md).
 * It will mirror sharepoint-lists-repository.ts: one table per list, the same columns and the same
 * revision check. Until then, choosing VITE_DATA_BACKEND=dataverse shows a clear message.
 */
export class DataversePlanRepository implements PlanRepository {
  readonly backend = "dataverse" as const;
  load(): Promise<Plan | null> { return Promise.reject(notReady()); }
  save(): Promise<void> { return Promise.reject(notReady()); }
}

function notReady() {
  return new Error("Dataverse is not set up in this version yet. Use sharepoint-json or sharepoint for now (docs/DATAVERSE_MIGRATION.md).");
}
