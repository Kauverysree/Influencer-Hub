import { getMasters } from "./masters";
import { type PublicInfluencer } from "./public-people";
import { getSettings } from "./settings";
const SIZES = [
  { value: "0-50000", label: "Under 50K" },
  { value: "50000-100000", label: "50K to 100K" },
  { value: "100000-500000", label: "100K to 500K" },
  { value: "500000-9999999999", label: "Over 500K" },
];
/** The same search on the website and in the brand login. Only choices that lead to someone are offered. */
export async function findInfluencers(all: PublicInfluencer[], q: Record<string, string>) {
  const m = await getMasters(),
    w = (await getSettings()).website,
    text = (q.q ?? "").toLowerCase(),
    [min, max] = (q.size ?? "").split("-").map(Number);
  const list = all.filter(
    (p) =>
      (!text || [p.name, p.tagline, p.city, ...p.niches.map((n) => n.name)].join(" ").toLowerCase().includes(text)) &&
      (!q.niche || p.nicheIds.includes(Number(q.niche))) &&
      (!q.city || p.cityId === Number(q.city)) &&
      (!q.language || p.languageIds.includes(Number(q.language))) &&
      (!q.platform || p.platforms.some((x) => x.id === Number(q.platform))) &&
      (!max || !w.showFollowers || (p.followers >= min && p.followers < max)),
  );
  const used = (type: string, has: (p: PublicInfluencer, id: number) => boolean) =>
    m
      .list(type)
      .filter((i) => all.some((p) => has(p, i.id)))
      .map((i) => ({ value: i.id, label: i.name }));
  const selects = [
    { name: "niche", label: "Any niche", options: used("niche", (p, i) => p.nicheIds.includes(i)) },
    ...(w.showCity ? [{ name: "city", label: "Any city", options: used("city", (p, i) => p.cityId === i) }] : []),
    { name: "platform", label: "Any platform", options: used("platform", (p, i) => p.platforms.some((x) => x.id === i)) },
    ...(w.showLanguages
      ? [{ name: "language", label: "Any language", options: used("language", (p, i) => p.languageIds.includes(i)) }]
      : []),
    ...(w.showFollowers ? [{ name: "size", label: "Any follower count", options: SIZES }] : []),
  ];
  return { list, selects };
}
