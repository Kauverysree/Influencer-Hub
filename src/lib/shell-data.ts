import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { cached } from "./cache";
import { when } from "./format";

/** The newest notices of one person. */
export async function notesFor(userId: string) {
  const rows = await db
    .select()
    .from(t.notifications)
    .where(eq(t.notifications.userId, userId))
    .orderBy(desc(t.notifications.id))
    .limit(40);
  return rows.map((n) => ({ id: n.id, title: n.title, link: n.link, read: n.read, at: when(n.createdAt) }));
}
/** The small numbers in the office menu. A number only shows beside a page this login may open. */
export const officeCounts = () =>
  cached(
    "office-counts",
    async () => {
      const [open, unread, people, brands, resets] = await Promise.all([
        db.$count(t.requests, inArray(t.requests.state, ["new", "accepted", "declined"])),
        db.$count(t.messages, and(eq(t.messages.fromOffice, false), isNull(t.messages.readAt))),
        db.$count(t.influencers, and(eq(t.influencers.status, "pending"), isNull(t.influencers.deletedAt))),
        db.$count(t.brands, and(eq(t.brands.status, "pending"), isNull(t.brands.deletedAt))),
        db.$count(t.user, isNotNull(t.user.resetAskedAt)),
      ]);
      return { open, unread, people, brands, resets };
    },
    true,
  );
