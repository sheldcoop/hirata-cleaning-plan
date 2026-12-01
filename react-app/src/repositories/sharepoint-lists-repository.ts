/**
 * Lists mode: one SharePoint list per collection (HCP_Users, HCP_Tools, HCP_Tasks, HCP_History, …,
 * see SHAREPOINT_LISTS.md). Every item stores the complete record in `data_json` (what the app reads
 * back, so no field is ever lost) and mirrors a few fields into columns for views, filters and Power BI.
 * Settings and the plan's revision live in one item of HCP_Meta.
 * Save writes only items whose record changed, deletes removed ones, then bumps the revision. If
 * someone else saved since the last load, nothing is written. Same design as the ABF Tracker.
 */
import { changedByError, type Plan, type PlanRepository } from "./repository";
import type { ListClient, ListItem } from "./sharepoint/list-client";

/** Plan collection -> SharePoint list, in save order (lookups first, history last). */
export const COLLECTIONS: Array<[string, string]> = [
  ["users", "HCP_Users"], ["tools", "HCP_Tools"], ["tasks", "HCP_Tasks"], ["exceptions", "HCP_Exceptions"],
  ["magazines", "HCP_Magazines"], ["mag_events", "HCP_MagEvents"], ["history", "HCP_History"],
];
export const META_LIST = "HCP_Meta";
/** Columns mirrored for views (besides Title, app_id and data_json). */
export const MIRROR: Record<string, string[]> = {
  users: ["name", "email", "role", "active"],
  tools: ["name", "kind", "status", "archived"],
  tasks: ["tool_id", "due_date", "status", "task_type"],
  exceptions: ["tool_id"],
  magazines: ["name", "archived"],
  mag_events: ["magazine_id", "at"],
  history: ["tool_id", "action", "at", "user_id"],
};
const PARALLEL = 6;
type Snap = Map<string, { itemId: string; json: string }>;

async function inBatches(tasks: Array<() => Promise<unknown>>) {
  for (let i = 0; i < tasks.length; i += PARALLEL) await Promise.all(tasks.slice(i, i + PARALLEL).map((t) => t()));
}

export function toItem(collection: string, r: Record<string, unknown>): Record<string, unknown> {
  const item: Record<string, unknown> = { Title: String(r.id ?? "").slice(0, 255), app_id: String(r.id ?? ""), data_json: JSON.stringify(r) };
  for (const f of MIRROR[collection] ?? []) {
    const v = r[f];
    item[f] = v === undefined || v === null ? null : typeof v === "boolean" ? v : typeof v === "number" ? v : String(v).slice(0, 255);
  }
  return item;
}

export class SharePointListsRepository implements PlanRepository {
  readonly backend = "sharepoint" as const;
  private snaps = new Map<string, Snap>();
  private metaItemId: string | null = null;
  private loadedRevision = 0;
  /** The plan as last loaded or saved; reused while the revision row says nothing changed. */
  private cached: Plan | null = null;
  readonly loadWarnings: string[] = [];

  constructor(private readonly client: ListClient, private readonly listName: (defaultName: string) => string = (n) => n) {}

  private lists() { return [...COLLECTIONS.map(([, l]) => this.listName(l)), this.listName(META_LIST)]; }

  async load(): Promise<Plan | null> {
    this.client.ensureLists(this.lists());
    // The store reads before every action and every minute: read the small revision row first and
    // reuse the last plan when nobody saved since (1 SharePoint call instead of 9).
    const metaItems = await this.client.readAll(this.listName(META_LIST));
    const meta = this.readMeta(metaItems);
    if (meta && this.cached && (meta.revision ?? 0) === this.loadedRevision) return this.cached;
    this.loadWarnings.length = 0;
    const per = await Promise.all(COLLECTIONS.map(([, l]) => this.client.readAll(this.listName(l))));
    if (!meta) { this.snaps = new Map(COLLECTIONS.map(([c]) => [c, new Map()])); this.loadedRevision = 0; this.cached = null; return null; }
    const plan: Plan = { ...meta };
    this.snaps = new Map();
    COLLECTIONS.forEach(([c, l], i) => {
      const snap: Snap = new Map();
      const rows: Record<string, unknown>[] = [];
      for (const item of per[i]) {
        let r: Record<string, unknown> | null = null;
        try { r = JSON.parse(String(item.data_json ?? "")); } catch { r = null; }
        if (!r || typeof r !== "object" || !r.id) { this.loadWarnings.push(`${l} item ${item.ID} has no readable data_json and was skipped`); continue; }
        if (snap.has(String(r.id))) { this.loadWarnings.push(`${l} has two items for ${r.id}; item ${item.ID} was skipped`); continue; }
        snap.set(String(r.id), { itemId: String(item.ID), json: JSON.stringify(r) });
        rows.push(r);
      }
      plan[c] = rows;
      this.snaps.set(c, snap);
    });
    this.loadedRevision = plan.revision ?? 0;
    this.cached = plan;
    return plan;
  }

  async save(plan: Plan): Promise<void> {
    const cur = this.readMeta(await this.client.readAll(this.listName(META_LIST)));
    if (cur && (cur.revision ?? 0) !== this.loadedRevision) throw changedByError(cur.saved_by, cur.saved_at);
    this.cached = null;   // if this save fails half way, the next load reads what is really stored
    const writes: Array<() => Promise<unknown>> = [], deletes: Array<() => Promise<unknown>> = [];
    for (const [c, l] of COLLECTIONS) {
      const list = this.listName(l);
      const snap = this.snaps.get(c) ?? new Map();
      this.snaps.set(c, snap);
      const seen = new Set<string>();
      for (const r of (plan[c] as Record<string, unknown>[] | undefined) ?? []) {
        const id = String(r.id), json = JSON.stringify(r), prev = snap.get(id);
        seen.add(id);
        if (prev?.json === json) continue;
        writes.push(async () => {
          if (prev) { await this.client.update(list, prev.itemId, toItem(c, r)); snap.set(id, { itemId: prev.itemId, json }); }
          else snap.set(id, { itemId: await this.client.create(list, toItem(c, r)), json });
        });
      }
      for (const [id, prev] of snap) if (!seen.has(id)) deletes.push(async () => { await this.client.remove(list, prev.itemId); snap.delete(id); });
    }
    await inBatches(writes);
    await inBatches(deletes);
    // everything that is not a collection (settings, revision, dates) goes into the meta item
    const meta: Plan = {};
    for (const [k, v] of Object.entries(plan)) if (!COLLECTIONS.some(([c]) => c === k)) meta[k] = v;
    const fields = { Title: "meta", app_id: "meta", data_json: JSON.stringify(meta), revision: plan.revision ?? 0 };
    if (this.metaItemId) await this.client.update(this.listName(META_LIST), this.metaItemId, fields);
    else this.metaItemId = await this.client.create(this.listName(META_LIST), fields);
    this.loadedRevision = plan.revision ?? 0;
    this.cached = JSON.parse(JSON.stringify(plan));
  }

  private readMeta(items: ListItem[]): Plan | null {
    const item = items.find((i) => i.app_id === "meta" || i.Title === "meta");
    if (!item) return null;
    this.metaItemId = String(item.ID);
    try { return JSON.parse(String(item.data_json)) as Plan; } catch { return { revision: Number(item.revision) || 0 }; }
  }
}
