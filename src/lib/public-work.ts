import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { getMasters } from "./masters";
import { isPublic } from "./public-people";
import type { PublicWork } from "@/components/site-parts";
import { getSettings } from "./settings";

export async function publicWork(extra?: SQL, limit = 12, anyone = false): Promise<PublicWork[]> {
  const m = await getMasters(),
    s = await getSettings();
  const rows = await db
    .select({ w: t.works, name: t.influencers.name, slug: t.influencers.slug, isSample: t.influencers.isSample })
    .from(t.works)
    .innerJoin(t.influencers, eq(t.influencers.id, t.works.influencerId))
    .where(and(anyone ? undefined : isPublic, eq(t.works.visible, true), eq(t.works.approved, true), extra))
    .orderBy(desc(t.works.featured), desc(t.works.postedOn), desc(t.works.id))
    .limit(limit);
  /* a link to the post also reveals the influencer's account, so it follows the same switch */
  return rows.map(({ w, name, slug, isSample }) => ({
    id: w.id,
    title: w.title,
    brandName: w.brandName,
    image: w.image,
    url: s.website.showHandles ? w.url : "",
    views: s.website.showEngagement ? w.views : 0,
    platform: m.name(w.platformId),
    work: m.name(w.workTypeId),
    name,
    slug,
    isSample,
  }));
}
export const worksOf = (id: number, anyone = false) => publicWork(inArray(t.works.influencerId, [id]), 24, anyone);
