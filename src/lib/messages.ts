import { desc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { when } from "./format";
/** The last messages between the office and one brand or influencer. A name from the office is never shown to them, only "The office". */
export async function threadOf(side: { brandId: number } | { influencerId: number }, viewer: "office" | "them") {
  const rows = await db
    .select()
    .from(t.messages)
    .where("brandId" in side ? eq(t.messages.brandId, side.brandId) : eq(t.messages.influencerId, side.influencerId))
    .orderBy(desc(t.messages.id))
    .limit(200);
  return rows.reverse().map((r) => ({
    id: r.id,
    mine: r.fromOffice === (viewer === "office"),
    author: r.fromOffice ? (viewer === "office" ? r.author : "The office") : r.author,
    body: r.body,
    about: r.about,
    at: when(r.createdAt),
    read: !!r.readAt,
  }));
}
