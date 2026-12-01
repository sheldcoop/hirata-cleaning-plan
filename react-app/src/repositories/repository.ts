/**
 * Where the plan lives. The legacy store reads the whole plan before every action and writes it
 * back after (rule R17); a repository does that against SharePoint (lists or one JSON document)
 * or this browser (local test mode).
 */
export type BackendKind = "local" | "sharepoint" | "sharepoint-json" | "dataverse";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Plan = Record<string, any> & { revision?: number };

export interface PlanRepository {
  readonly backend: BackendKind;
  /** The stored plan, or null when there is none yet (first run: "Create new plan"). */
  load(): Promise<Plan | null>;
  /**
   * Stores the plan. Refuses (throws "Data was changed by …") when someone else saved since the
   * last load, so the store re-reads and the person tries again on fresh data.
   */
  save(plan: Plan): Promise<void>;
  /** Earlier versions kept by the storage (JSON mode keeps the last 10), newest first. */
  versions?(): Promise<PlanVersion[]>;
  /** One earlier version, to look at or restore. */
  loadVersion?(revision: number): Promise<Plan | null>;
}

export interface PlanVersion { revision: number; saved_at: string | null; saved_by: string | null }

export const changedByError = (by?: string | null, at?: string | null) =>
  new Error(`Data was changed by ${by ?? "someone else"} at ${at ?? "an unknown time"}. Please try again.`);
