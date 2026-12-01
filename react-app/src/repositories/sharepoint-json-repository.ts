/**
 * Single-document mode: the whole plan as ONE JSON document (the same format as hirata_data.json),
 * stored in the SharePoint list HCP_Document, split into parts of 60,000 characters (a list text
 * column holds about 63,000). A new revision is written completely before anything else is removed,
 * so a reader always finds one complete revision; leftovers of a failed save are cleaned up by the
 * next save. Same design as the ABF Tracker.
 */
import { changedByError, type Plan, type PlanRepository } from "./repository";
import type { ListClient, ListItem } from "./sharepoint/list-client";

export const PART_CHARS = 60000;
interface Part { itemId: string; rev: number; no: number; content: string }

export class SharePointJsonRepository implements PlanRepository {
  readonly backend = "sharepoint-json" as const;
  private loadedRevision = 0;
  constructor(private readonly client: ListClient, private readonly list: string) {}

  private async parts(): Promise<Part[]> {
    return (await this.client.readAll(this.list)).map((i: ListItem) => ({ itemId: String(i.ID), rev: Number(i.doc_rev) || 0, no: Number(i.part_no) || 0, content: String(i.content ?? "") }));
  }
  /** Newest revision whose parts are all there and form valid JSON. */
  private newest(parts: Part[]): Plan | null {
    for (const rev of [...new Set(parts.map((p) => p.rev))].sort((a, b) => b - a)) {
      const mine = parts.filter((p) => p.rev === rev).sort((a, b) => a.no - b.no);
      if (!mine.length || mine.some((p, i) => p.no !== i + 1)) continue;
      try { const plan = JSON.parse(mine.map((p) => p.content).join("")) as Plan; if (plan && Array.isArray(plan.tools)) return { ...plan, revision: rev }; } catch { /* try older */ }
    }
    return null;
  }
  async load(): Promise<Plan | null> {
    this.client.ensureLists([this.list]);
    const plan = this.newest(await this.parts());
    this.loadedRevision = plan?.revision ?? 0;
    return plan;
  }
  async save(plan: Plan): Promise<void> {
    const before = await this.parts();
    const cur = this.newest(before);
    if (cur && cur.revision !== this.loadedRevision) throw changedByError(cur.saved_by, cur.saved_at);
    // the store already counted the revision up; stay above any leftover of a failed save
    let rev = plan.revision ?? this.loadedRevision + 1;
    const top = Math.max(0, ...before.map((p) => p.rev));
    if (top >= rev) rev = top + 1;
    const json = JSON.stringify({ ...plan, revision: rev });
    for (let i = 0, n = Math.ceil(json.length / PART_CHARS); i < n; i++) {
      await this.client.create(this.list, { Title: `rev ${rev} part ${i + 1}/${n}`, doc_rev: rev, part_no: i + 1, content: json.slice(i * PART_CHARS, (i + 1) * PART_CHARS) });
    }
    for (const p of before) await this.client.remove(this.list, p.itemId);
    this.loadedRevision = rev;
    plan.revision = rev;
  }
}
