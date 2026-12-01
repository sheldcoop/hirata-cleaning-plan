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
