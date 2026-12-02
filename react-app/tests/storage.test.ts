// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { MemoryListClient } from "../src/repositories/sharepoint/list-client";
import { SharePointListsRepository } from "../src/repositories/sharepoint-lists-repository";
import { SharePointJsonRepository, PART_CHARS } from "../src/repositories/sharepoint-json-repository";
import { LocalPlanRepository } from "../src/repositories/local-repository";
import type { PlanRepository } from "../src/repositories/repository";
import { attachRepository, store } from "../src/store/hcp";

/** A fresh plan created by the real legacy store, saved through `repo`. */
async function newPlan(repo: PlanRepository) {
  attachRepository(repo);
  const d = await store().createPlan(null);
  const admin = d.users.find((u: { role: string }) => u.role === "admin");
  store().resumeAdmin(admin.id);
  return d;
}
const strip = (p: Record<string, unknown>) => { const { revision, saved_at, saved_by, ...rest } = p; void revision; void saved_at; void saved_by; return rest; };

const backends: Array<[string, () => { repo: () => PlanRepository; client?: MemoryListClient }]> = [
  ["SharePoint lists", () => { const client = new MemoryListClient(); return { client, repo: () => new SharePointListsRepository(client) }; }],
  ["SharePoint JSON document", () => { const client = new MemoryListClient(); return { client, repo: () => new SharePointJsonRepository(client, "HCP_Document") }; }],
  ["this browser", () => { localStorage.clear(); return { repo: () => new LocalPlanRepository() }; }],
];

describe.each(backends)("%s", (_name, make) => {
  it("first run: no plan, then Create new plan stores tools, PM tools, magazines and people", async () => {
    const { repo } = make();
    expect(await repo().load()).toBeNull();
    const d = await newPlan(repo());
    const back = await repo().load();
    expect(back!.tools.length).toBe(d.tools.length);
    expect(back!.magazines.length).toBe(35);
    expect(strip(back!)).toEqual(strip(JSON.parse(JSON.stringify(d))));
  });

  it("complete, postpone and undo go through the legacy rules and are read back by another PC", async () => {
    const { repo } = make();
    const r1 = repo();
    await newPlan(r1);
    const S = store();
    const op = S.current().users.find((u: { role: string }) => u.role === "operator");
    const tasks = S.current().tasks.filter((t: { status: string }) => t.status === "open");
    const done = await S.complete(tasks[0].id, op.id, "fine");
    await S.postpone(tasks[1].id, op.id, "", "busy");
    const other = await repo().load();
    expect(other!.tasks.find((t: { id: string }) => t.id === tasks[0].id).status).toBe("completed");
    expect(other!.history.filter((h: { action: string }) => ["completed", "postponed"].includes(h.action)).length).toBe(2);
    await S.undo(done.undo);
    expect((await repo().load())!.tasks.find((t: { id: string }) => t.id === tasks[0].id).status).toBe("open");
  });

  it("refuses a save based on an older read (someone else saved meanwhile)", async () => {
    const { repo } = make();
    const a = repo();
    await newPlan(a);
    const b = repo();
    const stale = await b.load();
    const fresh = await a.load();
    await a.save({ ...fresh!, revision: (fresh!.revision ?? 0) + 1, saved_by: "OP001" });
    await expect(b.save({ ...stale!, revision: (stale!.revision ?? 0) + 1 })).rejects.toThrow(/changed by OP001/);
  });
});

describe("SharePoint storage details", () => {
  it("lists mode writes only changed items", async () => {
    const client = new MemoryListClient();
    await newPlan(new SharePointListsRepository(client));
    client.calls = { create: 0, update: 0, remove: 0 };
    const op = store().current().users.find((u: { role: string }) => u.role === "operator");
    const task = store().current().tasks.find((t: { status: string }) => t.status === "open");
    await store().complete(task.id, op.id, "");
    // task updated, next task + history row created, meta updated
    expect(client.calls).toEqual({ create: 2, update: 2, remove: 0 });
  });

  it("JSON mode splits the plan into parts and keeps one complete revision", async () => {
    const client = new MemoryListClient();
    await newPlan(new SharePointJsonRepository(client, "HCP_Document"));
    const items = await client.readAll("HCP_Document");
    expect(items.every((i) => String(i.content).length <= PART_CHARS)).toBe(true);
    expect(new Set(items.map((i) => i.doc_rev)).size).toBe(1);
  });

  it("JSON mode: a save that stops half way leaves the last complete revision readable", async () => {
    const client = new MemoryListClient();
    const repo = new SharePointJsonRepository(client, "HCP_Document");
    await newPlan(repo);
    const before = await new SharePointJsonRepository(client, "HCP_Document").load();
    const create = client.create.bind(client);
    client.create = async () => { throw new Error("network"); };
    const op = store().current().users.find((u: { role: string }) => u.role === "operator");
    const task = store().current().tasks.find((t: { status: string }) => t.status === "open");
    await expect(store().complete(task.id, op.id, "")).rejects.toThrow("network");
    expect((await new SharePointJsonRepository(client, "HCP_Document").load())!.revision).toBe(before!.revision);
    client.create = create;
    await store().complete(task.id, op.id, "");
    expect((await new SharePointJsonRepository(client, "HCP_Document").load())!.tasks.find((t: { id: string }) => t.id === task.id).status).toBe("completed");
  });
});

describe("lists mode reads little when nothing changed", () => {
  it("re-reading an unchanged plan costs one call; a save by another PC triggers a full read", async () => {
    const client = new MemoryListClient();
    let reads = 0;
    const readAll = client.readAll.bind(client);
    client.readAll = async (l) => { reads++; return readAll(l); };
    const repo = new SharePointListsRepository(client);
    await newPlan(repo);
    await repo.load(); reads = 0;
    await repo.load();
    expect(reads).toBe(1);
    const other = new SharePointListsRepository(client);
    const p = (await other.load())!;
    await other.save({ ...p, revision: (p.revision ?? 0) + 1, saved_by: "OP002" });
    reads = 0;
    const fresh = await repo.load();
    expect(reads).toBe(8);   // meta once + the 7 collections
    expect(fresh!.saved_by).toBe("OP002");
  });
});

describe("JSON mode keeps earlier versions", () => {
  it("keeps the last 10 complete saves and can load any of them", async () => {
    const client = new MemoryListClient();
    const repo = new SharePointJsonRepository(client, "HCP_Document");
    await newPlan(repo);
    for (let i = 0; i < 14; i++) {
      const p = (await repo.load())!;
      await repo.save({ ...p, revision: (p.revision ?? 0) + 1, saved_by: `save${i}` });
    }
    const versions = await repo.versions();
    expect(versions).toHaveLength(10);
    expect(versions[0].saved_by).toBe("save13");
    expect(versions[0].revision).toBeGreaterThan(versions[9].revision);
    const old = await repo.loadVersion(versions[5].revision);
    expect(old!.saved_by).toBe(versions[5].saved_by);
    expect((await repo.load())!.saved_by).toBe("save13");
  });
});

describe("dataverse placeholder", () => {
  it("is selectable and says clearly that it is not set up yet", async () => {
    const { createRepository } = await import("../src/repositories/factory");
    const repo = createRepository({ appName: "x", backend: "dataverse", devUserName: "", devUserEmail: "", listPrefix: "HCP_" });
    expect(repo.backend).toBe("dataverse");
    await expect(repo.load()).rejects.toThrow(/Dataverse is not set up/);
  });
});

describe("connected list names", () => {
  it("finds a list whether the CLI (pac or pa) named it in lower case, with spaces or as written", async () => {
    const { findSourceName } = await import("../src/repositories/sharepoint/list-client");
    expect(findSourceName("ABF_RollPairs", { abf_rollpairs: {} })).toBe("abf_rollpairs");
    expect(findSourceName("ABF_RollPairs", { ABF_RollPairs: {} })).toBe("ABF_RollPairs");
    expect(findSourceName("ABF_RollPairs", { "abf rollpairs": {} })).toBe("abf rollpairs");
    expect(findSourceName("ABF_RollPairs", { abf_rolls: {} })).toBeNull();
  });
});
