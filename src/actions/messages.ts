"use server";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { run } from "@/lib/action";
import { entryId, isBrand, isInfluencer } from "@/lib/guards";
import { noContact } from "@/lib/forms";
import { parseFields, UserError, type Field, type Values } from "@/lib/fields";
import { allowed } from "@/lib/limits";
import { notifyBrand, notifyInfluencers, notifyStaff } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { can } from "@/lib/session";

/* ---------- Messages: always with the office ---------- */
const bodyField: Field[] = [{ name: "body", label: "Message", type: "textarea", required: true, max: 2000 }];
export async function writeToOffice(raw: Values) {
  return run(
    (me) => isBrand(me) || isInfluencer(me),
    async (me) => {
      if (!(await getSettings()).modules.requests) throw new UserError("Messages are switched off. Please call us.");
      if (!(await allowed(`message:${me.id}`, 40, 60))) throw new UserError("That is a lot of messages. Please wait a little, or call us.");
      const v = parseFields(bodyField, raw),
        side = isBrand(me) ? { brandId: me.brandId } : { influencerId: me.influencerId };
      await db.insert(t.messages).values({ ...side, fromOffice: false, author: me.name, body: v.body });
      await notifyStaff(
        "requests.manage",
        `Message from ${me.name}`,
        `/admin/messages?${isBrand(me) ? "brand" : "influencer"}=${me.brandId ?? me.influencerId}`,
      );
      return { message: "Message sent to the office" };
    },
  );
}
export async function writeFromOffice(to: { brandId?: number; influencerId?: number; about?: string }, raw: Values) {
  return run("requests.manage", async (me) => {
    const v = parseFields(bodyField, raw);
    noContact("Message", v.body);
    if (!!to.brandId === !!to.influencerId) throw new UserError("Choose who this message is for.");
    const side = to.brandId ? { brandId: entryId(to.brandId) } : { influencerId: entryId(to.influencerId) };
    await db
      .insert(t.messages)
      .values({ ...side, fromOffice: true, author: me.name, body: v.body, about: String(to.about ?? "").slice(0, 60) });
    if (side.brandId) await notifyBrand(side.brandId, "New message from the office", "/partner/messages");
    else await notifyInfluencers([side.influencerId!], "New message from the office", "/creator/messages");
    return { message: "Message sent" };
  });
}
/** Marks the other side's messages as read. */
export async function seenMessages(of: { brandId?: number; influencerId?: number }) {
  return run(
    (me) => can(me, "requests.manage") || isBrand(me) || isInfluencer(me),
    async (me) => {
      /* brands and influencers only ever reach their own conversation, whatever the browser sends */
      const at = isBrand(me) ? { brandId: me.brandId } : isInfluencer(me) ? { influencerId: me.influencerId } : of;
      const side = at.brandId ? eq(t.messages.brandId, entryId(at.brandId)) : eq(t.messages.influencerId, entryId(at.influencerId));
      const read = await db
        .update(t.messages)
        .set({ readAt: new Date() })
        .where(and(side, eq(t.messages.fromOffice, me.portal !== "admin"), isNull(t.messages.readAt)))
        .returning({ id: t.messages.id });
      return { same: !read.length };
    },
  );
}
