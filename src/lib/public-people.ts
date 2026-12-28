import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { db, ensureReady, schema as t } from "@/db";
import { cached } from "./cache";
import { getSettings } from "./settings";
import { getMasters } from "./masters";

/* ---------- What the public and brands may see. Phone, email, rates and notes never leave this function. ---------- */
export type PublicInfluencer = {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  photo: string | null;
  cover: string | null;
  verified: boolean;
  city: string;
  cityId: number | null;
  niches: { id: number; name: string }[];
  nicheIds: number[];
  languageIds: number[];
  languages: string[];
  featured: boolean;
  followers: number;
  engagement: number;
  platforms: { id: number; name: string; followers: number }[];
  /** null when this person has no Instagram account on file. The name and the link stay empty when the office hides them. */
  instagram: { handle: string; url: string; followers: number; engagement: number } | null;
  isSample: boolean;
};
export const isPublic = and(eq(t.influencers.visible, true), eq(t.influencers.status, "active"), isNull(t.influencers.deletedAt));

/** Everyone the website shows. */
export const publicPeople = () => cached("public-people", () => publicInfluencers(isPublic), true);
export async function publicInfluencers(where: SQL | undefined): Promise<PublicInfluencer[]> {
  await ensureReady();
  const { website: w } = await getSettings();
  const m = await getMasters();
  const rows = await db
    .select()
    .from(t.influencers)
    .where(where)
    .orderBy(desc(t.influencers.featured), asc(t.influencers.sort), asc(t.influencers.name));
  const profiles = rows.length
    ? await db
        .select()
        .from(t.profiles)
        .where(
          and(
            eq(t.profiles.visible, true),
            inArray(
              t.profiles.influencerId,
              rows.map((r) => r.id),
            ),
          ),
        )
    : [];
  const of = new Map<number, typeof profiles>();
  for (const p of profiles) (of.get(p.influencerId) ?? of.set(p.influencerId, []).get(p.influencerId)!).push(p);
  return rows.map((r) => {
    const mine = (of.get(r.id) ?? []).sort((a, b) => b.followers - a.followers);
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      tagline: r.tagline,
      photo: r.photo,
      cover: r.cover,
      verified: !!r.verifiedAt,
      featured: r.featured,
      city: w.showCity ? m.name(r.cityId) : "",
      cityId: w.showCity ? r.cityId : null,
      niches: r.nicheIds.map((id) => ({ id, name: m.name(id) })).filter((n) => n.name),
      nicheIds: r.nicheIds,
      languages: w.showLanguages ? m.names(r.languageIds) : [],
      languageIds: w.showLanguages ? r.languageIds : [],
      followers: w.showFollowers ? mine.reduce((a, p) => a + p.followers, 0) : 0,
      engagement: w.showEngagement ? averageEngagement(mine) : 0,
      platforms: mine.map((p) => ({ id: p.platformId, name: m.name(p.platformId), followers: w.showFollowers ? p.followers : 0 })),
      instagram:
        mine
          .filter((p) => m.name(p.platformId) === "Instagram")
          .map((p) => ({
            handle: w.showHandles ? p.handle : "",
            url: w.showHandles ? p.url || instagramUrl(p.handle) : "",
            followers: w.showFollowers ? p.followers : 0,
            engagement: w.showEngagement ? (p.engagement ?? 0) : 0,
          }))[0] ?? null,
      isSample: r.isSample,
    };
  });
}
/** Followers of each influencer on all their accounts together. */
export async function reachOf() {
  const rows = await db
    .select({ id: t.profiles.influencerId, followers: sql<number>`sum(${t.profiles.followers})::float8` })
    .from(t.profiles)
    .groupBy(t.profiles.influencerId);
  return new Map(rows.map((r) => [r.id, r.followers]));
}
/** The link that belongs to an Instagram name, or nothing when the name cannot be one. */
export const instagramUrl = (handle: string) => {
  const h = handle.trim().replace(/^@/, "");
  return /^[\w.]{1,30}$/.test(h) ? `https://www.instagram.com/${h}/` : "";
};
/** Weighted by followers, so a small account with a high number does not mislead. */
export function averageEngagement(list: { followers: number; engagement: number | null }[]) {
  const with_ = list.filter((p) => p.engagement && p.followers),
    total = with_.reduce((a, p) => a + p.followers, 0);
  return total ? Math.round((with_.reduce((a, p) => a + p.engagement! * p.followers, 0) / total) * 10) / 10 : 0;
}
