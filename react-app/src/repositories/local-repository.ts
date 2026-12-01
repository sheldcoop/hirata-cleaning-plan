import { changedByError, type Plan, type PlanRepository } from "./repository";

const KEY = "hcp.react.plan";

/** This browser only: for trying the app with test data. */
export class LocalPlanRepository implements PlanRepository {
  readonly backend = "local" as const;
  private loadedRevision = 0;
  async load(): Promise<Plan | null> {
    try {
      const raw = localStorage.getItem(KEY);
      const plan = raw ? (JSON.parse(raw) as Plan) : null;
      this.loadedRevision = plan?.revision ?? 0;
      return plan;
    } catch { return null; }
  }
  async save(plan: Plan): Promise<void> {
    const raw = localStorage.getItem(KEY);
    const cur = raw ? (JSON.parse(raw) as Plan) : null;
    if (cur && (cur.revision ?? 0) !== this.loadedRevision) throw changedByError(cur.saved_by, cur.saved_at);
    localStorage.setItem(KEY, JSON.stringify(plan));
    this.loadedRevision = plan.revision ?? 0;
  }
}
