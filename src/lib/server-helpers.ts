import crypto from "node:crypto";
import { headers } from "next/headers";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db, schema as t } from "@/db";
import { slugify } from "./format";
import { UserError } from "./fields";
import { allowed, forget, signInKey, visitorIp } from "./limits";

/** The database itself, or a save in progress that must succeed or fail as a whole. */
export type Tx = Pick<typeof db, "select" | "insert" | "update" | "delete">;
/** Holds one campaign until the save is finished, so two people cannot change its work or money at the same moment. */
export const holdDeal = (tx: Pick<typeof db, "execute">, id: number) => tx.execute(sql`select id from deals where id = ${id} for update`);
const duplicate = (e: unknown): boolean =>
  !!e && typeof e === "object" && ((e as { code?: string }).code === "23505" || duplicate((e as { cause?: unknown }).cause));

export async function freeSlug(table: typeof t.influencers | typeof t.brands, name: string, ownId?: number, tx: Tx = db) {
  const base = slugify(name);
  const taken = await tx
    .select({ id: table.id, slug: table.slug })
    .from(table)
    .where(sql`${table.slug} = ${base} or ${table.slug} like ${base + "-%"}`);
  const used = new Set(taken.filter((x) => x.id !== ownId).map((x) => x.slug));
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(`${base}-${i}`)) return `${base}-${i}`;
}
/** Easy to read out on the phone: no 0/O or 1/l. */
export function easyPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = (n: number) => Array.from({ length: n }, () => abc[crypto.randomInt(abc.length)]).join("");
  return `${pick(4)}-${pick(4)}-${pick(4)}`;
}
type NewUser = {
  name: string;
  email: string;
  password: string;
  roleId: number;
  status?: string;
  influencerId?: number | null;
  brandId?: number | null;
  mustChangePassword?: boolean;
  agreedAt?: Date | null;
  isSample?: boolean;
};
export async function createLogin(u: NewUser, tx: Tx = db) {
  const email = u.email.trim().toLowerCase();
  if (!email) throw new UserError("An email address is needed for a login.");
  const [dupe] = await tx.select({ id: t.user.id }).from(t.user).where(eq(t.user.email, email));
  if (dupe) throw new UserError("This email address already has a login.");
  const id = crypto.randomUUID();
  const password = await hashPassword(u.password);
  const save = async (x: Tx) => {
    await x.insert(t.user).values({
      id,
      name: u.name,
      email,
      roleId: u.roleId,
      status: u.status ?? "active",
      influencerId: u.influencerId ?? null,
      brandId: u.brandId ?? null,
      mustChangePassword: u.mustChangePassword ?? false,
      agreedAt: u.agreedAt ?? null,
      isSample: u.isSample ?? false,
    });
    await x.insert(t.account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password });
  };
  try {
    await (tx === db ? db.transaction(save) : save(tx));
  } catch (e) {
    if (duplicate(e)) throw new UserError("This email address already has a login.");
    throw e;
  }
  return id;
}
export async function setPassword(userId: string, password: string, mustChange: boolean) {
  const hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(t.account).set({ password: hash }).where(eq(t.account.userId, userId));
    await tx.update(t.user).set({ mustChangePassword: mustChange, resetAskedAt: null }).where(eq(t.user.id, userId));
    await signOutEverywhere(userId, tx);
  });
  const [u] = await db.select({ email: t.user.email }).from(t.user).where(eq(t.user.id, userId));
  if (u) await forget(signInKey(u.email));
}
/** Ends every session, and makes every remembered phone or computer ask for the code again. */
export async function signOutEverywhere(userId: string, tx: Tx = db) {
  await tx.delete(t.session).where(eq(t.session.userId, userId));
  await tx.delete(t.verification).where(and(eq(t.verification.value, userId), like(t.verification.identifier, "trust-device-%")));
}
export async function roleId(key: string) {
  const [r] = await db.select({ id: t.roles.id }).from(t.roles).where(eq(t.roles.key, key));
  return r.id;
}
/** Slows down anyone flooding the public forms. */
export async function slowDown(name: string, perPerson = 5, everyone = 300) {
  const ip = visitorIp(await headers());
  if (!(await allowed(`${name}:${ip}`, perPerson, 60)) || !(await allowed(`${name}:*`, everyone, 60)))
    throw new UserError("Too many forms sent in a short time. Please try again in an hour, or call us.");
}
export async function onlyRealInfluencers(ids: unknown): Promise<number[]> {
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 50);
  if (!clean.length) return [];
  const rows = await db.select({ id: t.influencers.id }).from(t.influencers).where(inArray(t.influencers.id, clean));
  const ok = new Set(rows.map((r) => r.id));
  return clean.filter((i) => ok.has(i));
}
