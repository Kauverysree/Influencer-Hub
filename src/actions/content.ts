"use server";
import { eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { entryId, stillThere } from "@/lib/guards";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { slugify } from "@/lib/format";

/* ---------- Templates and website pages ---------- */
export async function saveTemplate(id: number | null, raw: Values) {
  return run("templates.manage", async () => {
    const v = parseFields(
      [
        { name: "name", label: "Name", type: "text", required: true, max: 60 },
        {
          name: "audience",
          label: "Sent to",
          type: "select",
          required: true,
          options: ["brand", "influencer"].map((x) => ({ value: x, label: x })),
        },
        { name: "body", label: "Message", type: "textarea", required: true, max: 1500 },
        { name: "active", label: "In use", type: "toggle" },
      ],
      raw,
    ) as typeof t.templates.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.templates)
          .set(v)
          .where(eq(t.templates.id, entryId(id)))
          .returning({ id: t.templates.id }),
      );
    else await db.insert(t.templates).values({ ...v, sort: 50 });
    return { message: "Message saved" };
  });
}
export async function removeTemplate(id: number) {
  return run("templates.manage", async (me) => {
    const [gone] = await db
      .delete(t.templates)
      .where(eq(t.templates.id, entryId(id)))
      .returning({ name: t.templates.name });
    if (gone) await log(me, `Deleted the WhatsApp text ${gone.name}`);
    return { message: "Message deleted" };
  });
}
export async function savePage(id: number | null, raw: Values) {
  return run("website.manage", async (me) => {
    const v = parseFields(
      [
        { name: "title", label: "Page title", type: "text", required: true, max: 60 },
        { name: "body", label: "Text", type: "textarea", max: 30000 },
        {
          name: "place",
          label: "Link in",
          type: "select",
          required: true,
          options: ["menu", "footer"].map((x) => ({ value: x, label: x })),
        },
        { name: "visible", label: "Show this page", type: "toggle" },
        { name: "sort", label: "Position", type: "number" },
      ],
      raw,
    );
    const row = { ...v, sort: v.sort ?? 0 } as typeof t.sitePages.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.sitePages)
          .set(row)
          .where(eq(t.sitePages.id, entryId(id)))
          .returning({ id: t.sitePages.id }),
      );
    else {
      const slug = slugify(row.title);
      if ((await db.select().from(t.sitePages).where(eq(t.sitePages.slug, slug))).length)
        throw new UserError("A page with this title already exists.");
      await db.insert(t.sitePages).values({ ...row, slug });
    }
    await log(me, `Saved the website page ${row.title}`);
    return { message: "Page saved" };
  });
}
export async function removePage(id: number) {
  return run("website.manage", async (me) => {
    const [gone] = await db
      .delete(t.sitePages)
      .where(eq(t.sitePages.id, entryId(id)))
      .returning({ title: t.sitePages.title });
    if (gone) await log(me, `Deleted the website page ${gone.title}`);
    return { message: "Page deleted" };
  });
}
