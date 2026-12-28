import fs from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { dataDir, db, ensureReady, schema as t } from "@/db";
import { report, reportError } from "./logger";

const DAY = 864e5;
const before = (days: number) => new Date(Date.now() - days * DAY);

/** Only one copy of the app may do today's cleaning. The database decides which one, in a single step. */
async function myTurn() {
  const now = new Date().toISOString(),
    last = new Date(Date.now() - 20 * 36e5).toISOString();
  const won = await db
    .insert(t.settings)
    .values({ key: "housekeeping", value: { at: now } })
    .onConflictDoUpdate({ target: t.settings.key, set: { value: { at: now } }, setWhere: sql`${t.settings.value} ->> 'at' < ${last}` })
    .returning({ key: t.settings.key });
  return won.length > 0;
}
/** Photos that were uploaded a week ago or more, but that no profile, brand, work or setting uses. */
async function unusedPhotos() {
  const old = await db
    .select({ name: t.files.name })
    .from(t.files)
    .where(lt(t.files.createdAt, before(7)))
    .limit(500);
  if (!old.length) return [];
  const used = await db.execute<{ x: string }>(sql`
    select photo as x from influencers where photo is not null union all select cover from influencers where cover is not null union all select custom::text from influencers where custom <> '{}'
    union all select image from works where image is not null union all select logo from brands where logo is not null union all select custom::text from brands where custom <> '{}'
    union all select custom::text from deals where custom <> '{}' union all select value::text from settings union all select body from site_pages union all select image from "user" where image is not null`);
  const text = used.rows.map((r) => r.x).join("\n");
  return old.map((f) => f.name).filter((name) => !text.includes(name));
}
/** Throws away what nobody needs any more. Campaigns, payments, messages and the activity list are never touched. */
export async function clean() {
  const count = async (q: Promise<unknown[]>) => (await q).length;
  const done = {
    tries: await count(
      db
        .delete(t.attempts)
        .where(lt(t.attempts.at, before(2)))
        .returning({ id: t.attempts.id }),
    ),
    visits: await count(
      db
        .delete(t.rateLimit)
        .where(lt(t.rateLimit.lastRequest, Date.now() - DAY))
        .returning({ id: t.rateLimit.id }),
    ),
    sessions: await count(db.delete(t.session).where(lt(t.session.expiresAt, new Date())).returning({ id: t.session.id })),
    codes: await count(db.delete(t.verification).where(lt(t.verification.expiresAt, new Date())).returning({ id: t.verification.id })),
    notifications: await count(
      db
        .delete(t.notifications)
        .where(and(eq(t.notifications.read, true), lt(t.notifications.createdAt, before(180))))
        .returning({ id: t.notifications.id }),
    ),
    photos: 0,
  };
  const photos = await unusedPhotos();
  for (const name of photos) await fs.rm(path.join(/*turbopackIgnore: true*/ dataDir, "uploads", path.basename(name)), { force: true });
  if (photos.length) await db.delete(t.files).where(inArray(t.files.name, photos));
  done.photos = photos.length;
  return done;
}
export async function housekeeping() {
  try {
    await ensureReady();
    if (await myTurn()) report("info", "housekeeping", await clean());
  } catch (e) {
    reportError("housekeeping", e);
  }
}
