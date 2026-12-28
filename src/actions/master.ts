"use server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { entryId } from "@/lib/guards";
import { FIXED_LISTS, WITH_COLOR } from "@/lib/config";
import { getMasters } from "@/lib/masters";
import { masterFields } from "@/lib/forms";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { slugify } from "@/lib/format";

/* ---------- Master data ---------- */
export async function saveMasterType(raw: Values) {
  return run("master.manage", async (me) => {
    const v = parseFields(
      [
        { name: "name", label: "Name of the list", type: "text", required: true, max: 50 },
        { name: "hint", label: "What is it for?", type: "text", max: 120 },
      ],
      raw,
    );
    const key = slugify(v.name).replace(/-/g, "_");
    if ((await db.select().from(t.masterTypes).where(eq(t.masterTypes.key, key))).length)
      throw new UserError("A list with this name already exists.");
    await db.insert(t.masterTypes).values({ key, name: v.name, hint: v.hint, sort: 100 });
    await log(me, `Added master list ${v.name}`);
    return { message: `${v.name} added`, go: `/admin/master?list=${key}` };
  });
}
export async function removeMasterType(key: string) {
  return run("master.manage", async (me) => {
    const [used] = await db.select().from(t.customFields).where(eq(t.customFields.masterType, key));
    if (used) throw new UserError(`The extra field "${used.label}" uses this list. Change that field first.`);
    const [r] = await db
      .delete(t.masterTypes)
      .where(and(eq(t.masterTypes.key, key), eq(t.masterTypes.system, false)))
      .returning();
    if (!r) throw new UserError("Built-in lists cannot be deleted, because the app needs them.");
    await log(me, `Deleted master list ${r.name}`);
    return { message: `${r.name} deleted`, go: "/admin/master" };
  });
}
export async function saveMasterItem(type: string, id: number | null, raw: Values) {
  return run("master.manage", async (me) => {
    const [mt] = await db.select().from(t.masterTypes).where(eq(t.masterTypes.key, type));
    if (!mt) throw new UserError("This list no longer exists.");
    const { name, color, ...meta } = parseFields(masterFields(type, WITH_COLOR.includes(type)), raw);
    const m = await getMasters(),
      fixed = FIXED_LISTS.includes(type);
    if (fixed && !id) throw new UserError("The entries of this list are fixed. You can rename and recolour them.");
    const same = m.items.filter((i) => i.type === type);
    if (same.some((i) => i.id !== id && i.name.toLowerCase() === name.toLowerCase()))
      throw new UserError(`"${name}" is already in this list.`);
    if (id) {
      const old = same.find((i) => i.id === id);
      if (!old) throw new UserError("This entry no longer exists.");
      await needKind(
        type,
        same.map((i) => (i.id === id ? { ...i, meta } : i)),
      );
      await db
        .update(t.masterItems)
        .set({ name, color: color ?? null, meta: fixed ? old.meta : meta })
        .where(eq(t.masterItems.id, id));
    } else
      await db.insert(t.masterItems).values({ type, name, color: color ?? null, meta, sort: Math.max(-1, ...same.map((i) => i.sort)) + 1 });
    await log(me, `${id ? "Changed" : "Added"} ${name} in ${mt.name}`);
    return { message: `${name} saved` };
  });
}
/** Campaigns always need somewhere to start. */
async function needKind(type: string, items: { active: boolean; meta: Record<string, unknown> }[]) {
  const need = type === "deal_stage" ? ["enquiry", "active"] : [];
  for (const k of need)
    if (!items.some((i) => i.active && i.meta.kind === k))
      throw new UserError("Keep at least one stage for talking and one for confirmed campaigns.");
}
export async function setMasterItem(id: number, active: boolean) {
  return run("master.manage", async () => {
    const m = await getMasters(),
      it = m.get(entryId(id));
    if (!it) throw new UserError("This entry no longer exists.");
    if (FIXED_LISTS.includes(it.type)) throw new UserError("Every step of this list is needed, so it cannot be hidden.");
    await needKind(
      it.type,
      m.items.filter((i) => i.type === it.type).map((i) => (i.id === id ? { ...i, active: !!active } : i)),
    );
    await db.update(t.masterItems).set({ active: !!active }).where(eq(t.masterItems.id, it.id));
    return { message: active ? `${it.name} can be chosen again` : `${it.name} is hidden from new choices` };
  });
}
export async function moveMasterItem(id: number, step: -1 | 1) {
  return run("master.manage", async () => {
    const m = await getMasters(),
      it = m.get(entryId(id));
    if (!it) return;
    const list = m.items.filter((i) => i.type === it.type),
      at = list.findIndex((i) => i.id === id),
      to = at + (step < 0 ? -1 : 1);
    if (to < 0 || to >= list.length) return;
    [list[at], list[to]] = [list[to], list[at]];
    await db.transaction(async (tx) => {
      for (const [sort, i] of list.entries()) await tx.update(t.masterItems).set({ sort }).where(eq(t.masterItems.id, i.id));
    });
  });
}
export async function removeMasterItem(id: number) {
  return run("master.manage", async (me) => {
    const m = await getMasters(),
      it = m.get(entryId(id));
    if (!it) throw new UserError("This entry no longer exists.");
    if (FIXED_LISTS.includes(it.type)) throw new UserError("Every step of this list is needed, so it cannot be deleted.");
    const uses: Record<string, ReturnType<typeof sql>[]> = {
      niche: [sql`select 1 from influencers where ${id} = any(niche_ids)`],
      language: [sql`select 1 from influencers where ${id} = any(language_ids)`],
      city: [sql`select 1 from influencers where city_id = ${id}`, sql`select 1 from brands where city_id = ${id}`],
      platform: [sql`select 1 from influencer_profiles where platform_id = ${id}`, sql`select 1 from works where platform_id = ${id}`],
      work_type: [
        sql`select 1 from deal_items where work_type_id = ${id}`,
        sql`select 1 from influencer_rates where work_type_id = ${id}`,
        sql`select 1 from works where work_type_id = ${id}`,
        sql`select 1 from requests where work_type_id = ${id}`,
        sql`select 1 from influencers where ${id} = any(open_to)`,
      ],
      payment_method: [sql`select 1 from payments where method_id = ${id}`],
      industry: [sql`select 1 from brands where industry_id = ${id}`],
      deal_stage: [sql`select 1 from deals where stage_id = ${id}`],
    };
    for (const q of uses[it.type] ?? [])
      if ((await db.execute(sql`${q} limit 1`)).rows.length)
        throw new UserError(`"${it.name}" is in use, so it cannot be deleted. Hide it instead, and it will stop appearing in new choices.`);
    await needKind(
      it.type,
      m.items.filter((i) => i.type === it.type && i.id !== id),
    );
    await db.delete(t.masterItems).where(eq(t.masterItems.id, it.id));
    await log(me, `Deleted ${it.name} from master data`);
    return { message: `${it.name} deleted` };
  });
}

/* ---------- Extra fields ---------- */
export async function saveCustomField(id: number | null, raw: Values) {
  return run("master.manage", async (me) => {
    const types = await db.select().from(t.masterTypes);
    const v = parseFields(
      [
        {
          name: "entity",
          label: "Used on",
          type: "select",
          required: true,
          options: ["influencer", "brand", "deal"].map((x) => ({ value: x, label: x })),
        },
        { name: "label", label: "Question or label", type: "text", required: true, max: 60 },
        {
          name: "type",
          label: "Kind of answer",
          type: "select",
          required: true,
          options: ["text", "textarea", "number", "date", "select", "toggle", "url"].map((x) => ({ value: x, label: x })),
        },
        { name: "masterType", label: "Take choices from", type: "select", options: types.map((x) => ({ value: x.key, label: x.name })) },
        { name: "options", label: "Choices", type: "lines" },
        { name: "required", label: "Must be filled in", type: "toggle" },
        { name: "isPublic", label: "Show on the website", type: "toggle" },
        { name: "ownerCanEdit", label: "They can fill it in", type: "toggle" },
        { name: "active", label: "In use", type: "toggle" },
      ],
      raw,
    );
    if (v.type === "select" && !v.masterType && !v.options.length)
      throw new UserError("Add the choices, one per line, or pick a master list.");
    const row = {
      ...v,
      masterType: v.type === "select" ? (v.masterType ?? "") : "",
      options: v.type === "select" ? v.options : [],
    } as typeof t.customFields.$inferInsert;
    if (id) {
      const [old] = await db
        .select()
        .from(t.customFields)
        .where(eq(t.customFields.id, entryId(id)));
      if (!old) throw new UserError("This field no longer exists.");
      await db
        .update(t.customFields)
        .set({ ...row, entity: old.entity, key: old.key })
        .where(eq(t.customFields.id, old.id));
    } else {
      const taken = new Set(
        (await db.select({ key: t.customFields.key }).from(t.customFields).where(eq(t.customFields.entity, row.entity))).map((x) => x.key),
      );
      const base = slugify(row.label).replace(/-/g, "_");
      let key = base;
      for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
      await db.insert(t.customFields).values({ ...row, key, sort: taken.size });
    }
    await log(me, `${id ? "Changed" : "Added"} the field ${row.label}`);
    return { message: `${row.label} saved` };
  });
}
export async function removeCustomField(id: number) {
  return run("master.manage", async (me) => {
    const [f] = await db
      .delete(t.customFields)
      .where(eq(t.customFields.id, entryId(id)))
      .returning();
    if (f) await log(me, `Deleted the field ${f.label}`);
    return { message: "Field deleted" };
  });
}
