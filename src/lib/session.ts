import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, ensureReady, schema } from "@/db";
import { auth } from "./auth";
import { online, skipsPhoneCode } from "./limits";
import { getSettings, type AppSettings } from "./settings";

export type Me = {
  id: string;
  name: string;
  email: string;
  role: string;
  portal: "admin" | "influencer" | "brand";
  isSuper: boolean;
  perms: string[];
  influencerId: number | null;
  brandId: number | null;
  mustChangePassword: boolean;
  hasCode: boolean;
  needsCode: boolean;
  isSample: boolean;
  /** something to finish before this login may be used for anything else */
  todo: "password" | "code" | null;
};
/** Who is signed in. Role and status are read fresh each time, so a blocked login stops working at once. */
export const getMe = cache(async (): Promise<Me | null> => {
  await ensureReady();
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const [row] = await db
    .select()
    .from(schema.user)
    .innerJoin(schema.roles, eq(schema.roles.id, schema.user.roleId))
    .where(eq(schema.user.id, s.user.id));
  if (!row || row.user.status !== "active" || (row.user.isSample && online())) return null;
  const { user: u, roles: r } = row;
  const portal = r.portal as Me["portal"];
  if (portal === "influencer" && (!u.influencerId || !(await getSettings()).modules.influencerLogin)) return null;
  if (portal === "brand" && (!u.brandId || !(await getSettings()).modules.brandLogin)) return null;
  /* Office logins open everything, so online they need the phone code, unless SKIP_PHONE_CODE names them. */
  const needsCode = portal === "admin" && online() && !skipsPhoneCode(u.email);
  return {
    todo: u.mustChangePassword ? "password" : needsCode && !u.twoFactorEnabled ? "code" : null,
    hasCode: u.twoFactorEnabled,
    needsCode,
    isSample: u.isSample,
    id: u.id,
    name: u.name,
    email: u.email,
    role: r.name,
    portal,
    isSuper: r.key === "super_admin",
    perms: portal === "admin" ? r.permissions : [],
    influencerId: u.influencerId,
    brandId: u.brandId,
    mustChangePassword: u.mustChangePassword,
  };
});
export const can = (me: Me | null, perm: string) =>
  !!me && !me.todo && me.portal === "admin" && (me.isSuper || (perm !== "super" && me.perms.includes(perm)));
export const homeOf = (me: Me) => (me.portal === "admin" ? "/admin" : me.portal === "influencer" ? "/creator" : "/partner");

export const stepOf = (me: Me) => (me.todo === "password" ? "/change-password" : me.todo === "code" ? "/phone-code" : null);

/** The part of the app a permission belongs to. When that part is switched off, its pages and buttons stop working too. */
const PART: Record<string, keyof AppSettings["modules"]> = {
  deals: "deals",
  money: "deals",
  requests: "requests",
  shortlists: "shortlists",
  reports: "reports",
  templates: "templates",
};
export async function switchedOn(perm: string) {
  const part = PART[perm.split(".")[0]];
  return !part || (await getSettings()).modules[part];
}

/** Use at the top of every private page. */
export async function requirePortal(portal: Me["portal"]) {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.todo) redirect(stepOf(me)!);
  if (me.portal !== portal) redirect(homeOf(me));
  return me;
}
export async function requirePerm(perm: string) {
  const me = await requirePortal("admin");
  if (!can(me, perm) || !(await switchedOn(perm))) redirect("/admin?denied=1");
  return me;
}
