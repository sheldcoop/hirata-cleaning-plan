/**
 * The person using the app: from the Microsoft sign-in inside Power Apps, or a stand-in user locally.
 * Operators no longer pick their name from a list: the signed-in person is matched to a user of the
 * plan by email. Admins are users with role "admin" (no PIN).
 */
import type { Plan } from "../repositories/repository";

export interface CurrentUser { name: string; email: string; source: "power-apps" | "local" }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PlanUser = { id: string; operator_id: string; name: string; role: string; active: boolean; email?: string | null } & Record<string, any>;

export async function loadCurrentUser(fallback: { name: string; email: string }, timeoutMs = 4000): Promise<CurrentUser> {
  try {
    const { getContext } = await import("@microsoft/power-apps/app");
    const ctx = await Promise.race([getContext(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs))]);
    const email = ctx.user?.userPrincipalName?.trim();
    if (email) return { name: ctx.user.fullName?.trim() || email, email, source: "power-apps" };
  } catch { /* not inside Power Apps */ }
  return { ...fallback, source: "local" };
}

const same = (a?: string | null, b?: string | null) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

/** The plan user for the signed-in person: by email, then by name. */
export function findPlanUser(user: CurrentUser, plan: Plan | null): PlanUser | null {
  const users = (plan?.users ?? []) as PlanUser[];
  return users.find((u) => u.active && same(u.email, user.email)) ?? users.find((u) => u.active && same(u.name, user.name)) ?? null;
}

/** First-time setup: no active admin has an email yet, so nobody could be matched as admin. */
export function needsAdminSetup(plan: Plan | null): boolean {
  return Boolean(plan && !((plan.users ?? []) as PlanUser[]).some((u) => u.active && u.role === "admin" && u.email));
}

/**
 * The admin user to act as, or null. Local stand-in: the first admin. First-time setup: the first admin,
 * so whoever opens the app can add emails in Settings > Users.
 */
export function adminFor(user: CurrentUser, plan: Plan | null): PlanUser | null {
  const users = (plan?.users ?? []) as PlanUser[];
  const firstAdmin = users.find((u) => u.active && u.role === "admin") ?? null;
  if (user.source === "local" || needsAdminSetup(plan)) return findPlanUser(user, plan)?.role === "admin" ? findPlanUser(user, plan) : firstAdmin;
  const me = findPlanUser(user, plan);
  return me && me.role === "admin" ? me : null;
}
