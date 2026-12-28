import { and, asc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { averageEngagement } from "./public-people";
import { getCustomFields, getMasters } from "./masters";
import { day } from "./format";
import { worksOf } from "./public-work";
import { getSettings } from "./settings";

/**
 * One influencer's profile for one kind of viewer. "public" is a brand or a website visitor: they never get a phone number,
 * an email or a price, and account names only if the office has switched that on.
 */
export async function profileOf(id: number, viewer: "public" | "own" | "office", shared = false) {
  const s = await getSettings(),
    w = s.website,
    m = await getMasters(),
    full = viewer !== "public";
  const [r] = await db.select().from(t.influencers).where(eq(t.influencers.id, id));
  if (!r) return null;
  const [socials, rates, works, fields] = await Promise.all([
    db
      .select()
      .from(t.profiles)
      .where(and(eq(t.profiles.influencerId, id), full ? undefined : eq(t.profiles.visible, true)))
      .orderBy(asc(t.profiles.id)),
    full
      ? db
          .select()
          .from(t.rates)
          .where(and(eq(t.rates.influencerId, id), eq(t.rates.side, "own")))
          .orderBy(asc(t.rates.id))
      : [],
    worksOf(id, full || shared),
    getCustomFields("influencer"),
  ]);
  const names = full || w.showHandles,
    reach = full || w.showFollowers,
    more = full || w.showEngagement;
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    tagline: r.tagline,
    bio: r.bio,
    photo: r.photo,
    cover: r.cover,
    verified: !!r.verifiedAt,
    status: r.status,
    visible: r.visible,
    city: full || w.showCity ? m.name(r.cityId) : "",
    niches: m.names(r.nicheIds),
    languages: full || w.showLanguages ? m.names(r.languageIds) : [],
    followers: reach ? socials.reduce((a, p) => a + p.followers, 0) : 0,
    engagement: more ? averageEngagement(socials) : 0,
    socials: socials.map((x) => ({
      id: x.id,
      platform: m.name(x.platformId),
      handle: names ? x.handle : "",
      url: names ? x.url : "",
      followers: reach ? x.followers : 0,
      avgViews: more ? x.avgViews : 0,
      engagement: more ? (x.engagement ?? 0) : 0,
    })),
    audience: { women: r.audienceWomen, age: r.audienceAge, places: r.audiencePlaces },
    prefs: { openTo: m.names(r.openTo), travels: r.travels, barter: r.barter, avoids: r.avoids, noticeDays: r.noticeDays },
    isSample: r.isSample,
    prices: rates.map((x) => ({ work: m.name(x.workTypeId), amount: x.amount, note: x.note })),
    works,
    extra: fields
      .filter((c) => full || c.isPublic)
      .map((c): [string, string] => {
        const v = r.custom[c.key];
        return [
          c.label,
          v === true ? "Yes" : v === false || v === null || v === undefined ? "" : c.type === "date" ? day(String(v)) : String(v),
        ];
      })
      .filter(([, v]) => v),
  };
}
export type ProfileData = NonNullable<Awaited<ReturnType<typeof profileOf>>>;
/** What is still missing, so a brand can judge this person. The share is simply how many of these are done. */
export function completeness(p: ProfileData) {
  const checks: [string, boolean, string][] = [
    ["Add your photo", !!p.photo, "/creator/profile?tab=edit"],
    ["Add a cover image", !!p.cover, "/creator/profile?tab=edit"],
    ["Write about yourself", p.bio.length > 40, "/creator/profile?tab=edit"],
    ["Choose your niches and languages", p.niches.length > 0 && p.languages.length > 0, "/creator/profile?tab=edit"],
    ["Describe your audience", p.audience.women !== null && !!p.audience.age, "/creator/profile?tab=edit"],
    ["Say what work you are open to", p.prefs.openTo.length > 0, "/creator/profile?tab=edit"],
    ["Add your social media", p.socials.length > 0, "/creator/profile?tab=social"],
    ["Add your prices", p.prices.length > 0, "/creator/profile?tab=prices"],
    ["Show two past campaigns", p.works.length > 1, "/creator/work"],
  ];
  return {
    share: Math.round((checks.filter((c) => c[1]).length / checks.length) * 100),
    missing: checks.filter((c) => !c[1]).map(([label, , href]) => ({ label, href })),
  };
}
