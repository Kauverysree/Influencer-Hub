import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { db, ensureReady, schema as t } from "@/db";
import { cached } from "./cache";
import type { Option, Values } from "./fields";
import type { StageKind } from "./money";

/* The lists the office can change: niches, cities, stages, payment methods and so on. */
export const getMasters = cache(async () => {
  const items = await cached(
    "master",
    async () => {
      await ensureReady();
      return db.select().from(t.masterItems).orderBy(asc(t.masterItems.sort), asc(t.masterItems.id));
    },
    true,
  );
  const byId = new Map(items.map((i) => [i.id, i]));
  return {
    items,
    get: (id: number | null | undefined) => (id ? byId.get(id) : undefined),
    name: (id: number | null | undefined) => (id ? (byId.get(id)?.name ?? "") : ""),
    names: (ids: number[]) => ids.map((i) => byId.get(i)?.name).filter(Boolean) as string[],
    list: (type: string) => items.filter((i) => i.type === type && i.active),
    /** Choices for a form. Hidden entries stay available only where they are already used. */
    options: (type: string, keep: (number | null | undefined)[] = []): Option[] =>
      items
        .filter((i) => i.type === type && (i.active || keep.includes(i.id)))
        .map((i) => ({ value: i.id, label: i.name, color: i.color })),
    kind: (id: number) => (byId.get(id)?.meta.kind ?? "enquiry") as StageKind,
  };
});
export type Masters = Awaited<ReturnType<typeof getMasters>>;

/* ---------- Extra fields added by the admin ---------- */
export const getCustomFields = cache(async (entity: string) => {
  const all = await cached(
    "fields",
    async () => {
      await ensureReady();
      return db
        .select()
        .from(t.customFields)
        .where(eq(t.customFields.active, true))
        .orderBy(asc(t.customFields.sort), asc(t.customFields.id));
    },
    true,
  );
  return all.filter((f) => f.entity === entity);
});
export const splitCustom = (v: Values, old: Record<string, unknown> = {}) => {
  const base: Values = {},
    custom: Record<string, unknown> = { ...old };
  for (const [k, x] of Object.entries(v)) k.startsWith("c_") ? (custom[k.slice(2)] = x) : (base[k] = x);
  return { base, custom };
};
export const spreadCustom = (custom: Record<string, unknown>) => Object.fromEntries(Object.entries(custom).map(([k, v]) => [`c_${k}`, v]));
