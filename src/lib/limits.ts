import crypto from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { PREFIX, viaRedis } from "./redis";

/** The app is online when it has a web address of its own. Then the stricter rules apply. */
export const online = () => !!process.env.APP_URL;

/** For testing only: emails listed in SKIP_PHONE_CODE need no phone code online, so their password alone opens the office. */
export const skipsPhoneCode = (email: string) =>
  (process.env.SKIP_PHONE_CODE ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .includes(email.toLowerCase());

/**
 * The visitor's address. The web server in front of the app writes the last entry of this list.
 * Everything before it comes from the visitor and may be made up, so it is never used.
 */
export const visitorIp = (h: Headers) => h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";

/* Looks, decides and counts in one step, so a hundred tries at the same moment cannot slip through together. */
const TRY = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[1] - ARGV[2])
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return 1`;
const limitKey = (key: string) => `${PREFIX}try:${key}`;

/** Counts one try and says whether it is still allowed. Kept in Redis, or in the database, so a restart does not reset it. */
export async function allowed(key: string, max: number, minutes: number) {
  const fast = await viaRedis((r) => r.eval(TRY, 1, limitKey(key), Date.now(), minutes * 60e3, max, crypto.randomUUID()));
  if (fast !== undefined) return fast === 1;
  const mine = and(eq(t.attempts.key, key), gt(t.attempts.at, new Date(Date.now() - minutes * 60e3)));
  const count = async () =>
    (
      await db
        .select({ n: sql<number>`count(*)::int` })
        .from(t.attempts)
        .where(mine)
    )[0].n;
  /* someone who is already stopped is not written down again, so a flood of tries cannot fill the disk */
  if ((await count()) >= max) return false;
  await db.insert(t.attempts).values({ key });
  return (await count()) <= max;
}
export async function forget(key: string) {
  await viaRedis((r) => r.del(limitKey(key)));
  await db.delete(t.attempts).where(eq(t.attempts.key, key));
}
export const signInKey = (email: string) => `sign-in:${email.trim().toLowerCase().slice(0, 200)}`;
