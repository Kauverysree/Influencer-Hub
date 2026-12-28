"use server";
import { and, eq, ne } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { entryId } from "@/lib/guards";
import { PERMISSIONS } from "@/lib/config";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { createLogin, easyPassword, roleId, setPassword, signOutEverywhere } from "@/lib/server-helpers";
import { can, type Me } from "@/lib/session";

/* ---------- Roles (super admin only) ---------- */
export async function saveRole(id: number | null, name: string, permissions: string[]) {
  return run("super", async (me) => {
    const v = parseFields([{ name: "name", label: "Role name", type: "text", required: true, max: 40 }], { name });
    const perms = PERMISSIONS.map((p) => p.key).filter((k) => Array.isArray(permissions) && permissions.includes(k));
    if (id) {
      const [r] = await db
        .update(t.roles)
        .set({ name: v.name, permissions: perms })
        .where(and(eq(t.roles.id, entryId(id)), eq(t.roles.portal, "admin"), ne(t.roles.key, "super_admin")))
        .returning();
      if (!r) throw new UserError("This role cannot be changed.");
    } else await db.insert(t.roles).values({ key: `role_${Date.now()}`, name: v.name, permissions: perms });
    await log(me, `Saved the role ${v.name}`);
    return { message: "Role saved" };
  });
}
export async function removeRole(id: number) {
  return run("super", async (me) => {
    const [used] = await db
      .select({ id: t.user.id })
      .from(t.user)
      .where(eq(t.user.roleId, entryId(id)))
      .limit(1);
    if (used) throw new UserError("Someone still has this role. Give them another role first.");
    const [r] = await db
      .delete(t.roles)
      .where(and(eq(t.roles.id, entryId(id)), eq(t.roles.system, false)))
      .returning();
    if (!r) throw new UserError("Built-in roles cannot be deleted.");
    await log(me, `Deleted the role ${r.name}`);
    return { message: "Role deleted" };
  });
}

/* ---------- Logins ---------- */
/** A person can only hand out a role that allows no more than their own. */
async function allowedRole(me: Me, id: number) {
  const [r] = await db
    .select()
    .from(t.roles)
    .where(eq(t.roles.id, entryId(id)));
  if (!r) throw new UserError("This role no longer exists.");
  if (!me.isSuper && (r.key === "super_admin" || r.permissions.some((p) => !can(me, p))))
    throw new UserError("You cannot use a role that allows more than your own.");
  return r;
}
async function target(me: Me, userId: string) {
  const [u] = await db
    .select()
    .from(t.user)
    .where(eq(t.user.id, String(userId)));
  if (!u) throw new UserError("This login no longer exists.");
  if (u.id !== me.id) await allowedRole(me, u.roleId);
  return u;
}
export async function addLogin(raw: Values) {
  return run<{ email: string; password: string }>("users.manage", async (me) => {
    const v = parseFields(
      [
        { name: "name", label: "Name", type: "text", required: true, max: 80 },
        { name: "email", label: "Email", type: "email", required: true },
      ],
      raw,
    );
    const key = raw.influencerId ? "influencer" : raw.brandId ? "brand" : null;
    const role = await allowedRole(me, key ? await roleId(key) : entryId(raw.roleId));
    if (!key && role.portal !== "admin") throw new UserError("Open the influencer or brand and create the login there.");
    let link: { influencerId?: number; brandId?: number } = {},
      status = "active";
    if (key === "influencer") {
      const [i] = await db
        .select()
        .from(t.influencers)
        .where(eq(t.influencers.id, entryId(raw.influencerId)));
      if (!i) throw new UserError("This influencer no longer exists.");
      link = { influencerId: i.id };
      status = i.status === "active" ? "active" : "pending";
    }
    if (key === "brand") {
      const [b] = await db
        .select()
        .from(t.brands)
        .where(eq(t.brands.id, entryId(raw.brandId)));
      if (!b) throw new UserError("This brand no longer exists.");
      link = { brandId: b.id };
      status = b.status === "active" ? "active" : "pending";
    }
    const password = easyPassword();
    await createLogin({ ...v, ...link, status, password, roleId: role.id, mustChangePassword: true } as Parameters<typeof createLogin>[0]);
    await log(me, `Created a login for ${v.name}`);
    return { data: { email: v.email, password } };
  });
}
export async function resetPassword(userId: string) {
  return run<{ email: string; password: string }>("users.manage", async (me) => {
    const u = await target(me, userId);
    if (u.id === me.id) throw new UserError('Use "Change password" for your own login.');
    const password = easyPassword();
    await setPassword(u.id, password, true);
    await log(me, `Reset the password of ${u.name}`);
    return { data: { email: u.email, password } };
  });
}
export async function ignoreReset(userId: string) {
  return run("users.manage", async (me) => {
    const [u] = await db
      .update(t.user)
      .set({ resetAskedAt: null })
      .where(eq(t.user.id, String(userId)))
      .returning();
    if (u) await log(me, `Ignored the password request of ${u.name}`);
    return { message: "Removed from the list" };
  });
}
export async function setLogin(userId: string, change: { status?: "active" | "blocked"; roleId?: number }) {
  return run("users.manage", async (me) => {
    const u = await target(me, userId);
    if (u.id === me.id) throw new UserError("You cannot change your own login here.");
    const set: { status?: string; roleId?: number } = {};
    if (change.status === "active") {
      const [i] = u.influencerId ? await db.select().from(t.influencers).where(eq(t.influencers.id, u.influencerId)) : [],
        [b] = u.brandId ? await db.select().from(t.brands).where(eq(t.brands.id, u.brandId)) : [],
        owner = i ?? b;
      if (owner?.deletedAt) throw new UserError(`${owner.name} is in the bin. Restore them first, then the login works again.`);
      if (owner && owner.status !== "active")
        throw new UserError(`${owner.name} is not active. Make them active first, then the login works again.`);
    }
    if (change.status === "active" || change.status === "blocked") set.status = change.status;
    if (change.roleId) {
      const r = await allowedRole(me, change.roleId);
      if (r.portal !== "admin" || u.influencerId || u.brandId) throw new UserError("This role does not fit this login.");
      set.roleId = r.id;
    }
    await db.update(t.user).set(set).where(eq(t.user.id, u.id));
    if (set.status === "blocked") await db.delete(t.session).where(eq(t.session.userId, u.id));
    await log(me, `${set.status === "blocked" ? "Switched off" : set.status ? "Switched on" : "Changed"} the login of ${u.name}`);
    return { message: set.status === "blocked" ? "Login switched off" : set.status ? "Login switched on" : "Role changed" };
  });
}
export async function removeLogin(userId: string) {
  return run("users.manage", async (me) => {
    const u = await target(me, userId);
    if (u.id === me.id) throw new UserError("You cannot delete your own login.");
    await db.delete(t.user).where(eq(t.user.id, u.id));
    await log(me, `Deleted the login of ${u.name}`);
    return { message: "Login deleted" };
  });
}
/** For someone who lost their phone. They set up the code again at the next sign-in. */
export async function resetPhoneCode(userId: string) {
  return run("users.manage", async (me) => {
    const u = await target(me, userId);
    if (u.id === me.id) throw new UserError('Use "Phone code" in your own menu.');
    await db.transaction(async (tx) => {
      await tx.delete(t.twoFactor).where(eq(t.twoFactor.userId, u.id));
      await tx.update(t.user).set({ twoFactorEnabled: false }).where(eq(t.user.id, u.id));
      await signOutEverywhere(u.id, tx);
    });
    await log(me, `Reset the phone code of ${u.name}`);
    return { message: `${u.name} can sign in with the password, then set up a new phone code` };
  });
}
