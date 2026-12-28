import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { cached } from "./cache";
import { getMasters } from "./masters";
import { type PublicInfluencer } from "./public-people";

/** Brands the office shows on the website. */
export const publicBrands = () => cached("public-brands", loadPublicBrands, true);
async function loadPublicBrands() {
  const m = await getMasters();
  const rows = await db
    .select({ id: t.brands.id, name: t.brands.name, logo: t.brands.logo, industryId: t.brands.industryId, isSample: t.brands.isSample })
    .from(t.brands)
    .where(and(eq(t.brands.visible, true), eq(t.brands.status, "active"), eq(t.brands.hidden, false), isNull(t.brands.deletedAt)))
    .orderBy(asc(t.brands.sort), asc(t.brands.name));
  return rows.map(({ industryId, ...b }) => ({ ...b, industry: m.name(industryId) }));
}
export type PublicBrand = Awaited<ReturnType<typeof publicBrands>>[number];
/** Every category, with how many influencers are in it. */
export async function categories(people: PublicInfluencer[]) {
  return (await getMasters())
    .list("niche")
    .map((n) => ({ id: n.id, name: n.name, total: people.filter((p) => p.nicheIds.includes(n.id)).length }))
    .sort((a, b) => b.total - a.total);
}
/** Featured people first, then the rest in the order the office chose. */
export const inOrder = (people: PublicInfluencer[]) => [...people.filter((p) => p.featured), ...people.filter((p) => !p.featured)];
