// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { App } from "../src/App";
import { MemoryListClient } from "../src/repositories/sharepoint/list-client";
import { SharePointListsRepository } from "../src/repositories/sharepoint-lists-repository";
import { adminFor, findPlanUser, needsAdminSetup } from "../src/identity/current-user";
import { attachRepository, store } from "../src/store/hcp";

describe("sign-in", () => {
  it("matches people by email; first-time setup until an admin has an email", async () => {
    attachRepository(new SharePointListsRepository(new MemoryListClient()));
    const d = await store().createPlan(null);
    const me = { name: "Someone", email: "someone@ats.net", source: "power-apps" as const };
    expect(needsAdminSetup(d)).toBe(true);
    expect(adminFor(me, d)?.role).toBe("admin");
    const admin = d.users.find((u: { role: string }) => u.role === "admin");
    store().resumeAdmin(admin.id);
    await store().saveUser({ ...admin, email: "Boss@ATS.net", no_pin_needed: true });
    const d2 = store().current();
    expect(needsAdminSetup(d2)).toBe(false);
    expect(adminFor(me, d2)).toBeNull();
    expect(adminFor({ ...me, email: "boss@ats.net" }, d2)?.id).toBe(admin.id);
    expect(findPlanUser({ ...me, email: "boss@ats.net" }, d2)?.id).toBe(admin.id);
  });

  it("the shell renders before the plan is loaded", () => {
    const html = renderToString(<App appName="Hirata Cleaning Plan" repository={new SharePointListsRepository(new MemoryListClient())} currentUser={{ name: "A", email: "a@b.c", source: "local" }} />);
    expect(html).toContain("Hirata Cleaning Plan");
    expect(html).toContain("Starting…");
  });
});

describe("hidden sections", () => {
  it("PM plan and Magazines are hidden by default and come back with the switches in Settings", async () => {
    const { sections } = await import("../src/App");
    attachRepository(new SharePointListsRepository(new MemoryListClient()));
    const d = await store().createPlan(null);
    expect(sections(d)).toEqual({ pm: false, magazines: false });
    const admin = d.users.find((u: { role: string }) => u.role === "admin");
    store().resumeAdmin(admin.id);
    await store().saveSettings({ teams_webhook_url: "", theme_default: "white", show_pm: true });
    expect(sections(store().current())).toEqual({ pm: true, magazines: false });
    await store().saveSettings({ teams_webhook_url: "", theme_default: "white" });   // other settings saves keep the switches
    expect(sections(store().current())).toEqual({ pm: true, magazines: false });
    await store().saveSettings({ teams_webhook_url: "", theme_default: "white", show_pm: false, show_magazines: true });
    expect(sections(store().current())).toEqual({ pm: false, magazines: true });
    // the PM tools and magazines are still in the plan while hidden
    expect(store().current().tools.length).toBeGreaterThan(12);
  });
});

describe("hidden sections stay out of the exports", () => {
  it("History CSV and the Excel workbook leave out PM and Magazines while they are hidden", async () => {
    attachRepository(new SharePointListsRepository(new MemoryListClient()));
    const d = await store().createPlan(null);
    const admin = d.users.find((u: { role: string }) => u.role === "admin");
    store().resumeAdmin(admin.id);
    const R = (window as any).HCP.rules;
    const pmTool = d.tools.find((t: any) => R.isPm(t));
    const pmTask = store().current().tasks.find((t: any) => t.tool_id === pmTool.id && t.status === "open");
    const op = d.users.find((u: any) => u.role === "operator");
    await store().complete(pmTask.id, op.id, "pm done");
    const all = store().historyCsv({});
    expect(all).toContain(",PM,");
    expect(store().historyCsv({ hide_types: ["PM", "Magazine"] })).not.toContain(",PM,");
    const X = (window as any).HCP.xlsx, build = X.build;
    let names: string[] = [];
    X.build = (sheets: Array<{ name: string }>) => { names = sheets.map((s) => s.name); return build(sheets); };
    try {
      store().workbook(R.today(), R.today(), { pm: true, magazines: true });
      expect(names).not.toContain("PMs"); expect(names).not.toContain("Magazines"); expect(names).not.toContain("Magazine checks");
      expect(names).toContain("Cleanings");
      store().workbook(R.today(), R.today());
      expect(names).toContain("PMs"); expect(names).toContain("Magazines");
    } finally { X.build = build; }
  });
});
