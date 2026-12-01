/**
 * The plan's rules: the legacy js/config.js, rules.js, analytics.js, xlsx.js and store.js, unchanged
 * except for the marked REACT: edits in store.js. React plugs in a file adapter: when the store reads or
 * writes "hirata_data.json", the adapter loads or saves the plan through the repository (SharePoint or
 * this browser). The store's backup copy ("hirata_data.prev.json") is not needed: SharePoint keeps
 * version history, and the JSON mode keeps a complete revision while writing the next.
 */
import "../legacy/config.js";
import "../legacy/rules.js";
import "../legacy/analytics.js";
import "../legacy/xlsx.js";
import "../legacy/store.js";
import type { PlanRepository } from "../repositories/repository";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const HCP = () => (window as unknown as { HCP: Any }).HCP;
export const store = (): Any => HCP().store;
export const rules = (): Any => HCP().rules;
export const analytics = (): Any => HCP().analytics;
export const xlsx = (): Any => HCP().xlsx;
export const hcpConfig = (): Any => HCP().config;

/** The adapter interface the legacy store uses (read/write a named file). */
export function repositoryAdapter(repo: PlanRepository) {
  const dataFile = hcpConfig().data_file as string;
  return {
    async read(name: string): Promise<string | null> {
      if (name !== dataFile) return null;            // no backup file in SharePoint
      const plan = await repo.load();
      return plan ? JSON.stringify(plan) : null;
    },
    async write(name: string, text: string): Promise<void> {
      if (name !== dataFile) return;                  // backup copy: not needed
      await repo.save(JSON.parse(text));
    },
  };
}

export function attachRepository(repo: PlanRepository) { store().setAdapter(repositoryAdapter(repo)); }
