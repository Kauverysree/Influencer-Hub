import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

const send = async (ids: string[], title: string, link: string) => {
  if (ids.length) await db.insert(schema.notifications).values(ids.map((userId) => ({ userId, title, link })));
};
/** Tell everyone in the office who has this permission. */
export async function notifyStaff(perm: string, title: string, link: string) {
  const rows = await db
    .select({ id: schema.user.id, perms: schema.roles.permissions, key: schema.roles.key })
    .from(schema.user)
    .innerJoin(schema.roles, eq(schema.roles.id, schema.user.roleId))
    .where(and(eq(schema.roles.portal, "admin"), eq(schema.user.status, "active")));
  await send(
    rows.filter((r) => r.key === "super_admin" || r.perms.includes(perm)).map((r) => r.id),
    title,
    link,
  );
}
export async function notifyInfluencers(ids: number[], title: string, link: string) {
  if (!ids.length) return;
  await send(
    (await db.select({ id: schema.user.id }).from(schema.user).where(inArray(schema.user.influencerId, ids))).map((u) => u.id),
    title,
    link,
  );
}
export async function notifyBrand(brandId: number, title: string, link: string) {
  await send(
    (await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.brandId, brandId))).map((u) => u.id),
    title,
    link,
  );
}
