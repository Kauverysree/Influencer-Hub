import type { MetadataRoute } from "next";
import { publicPeople } from "@/lib/public-people";
import { getSettings } from "@/lib/settings";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (!base || !(await getSettings()).modules.website) return [];
  const people = (await publicPeople()).filter((p) => !p.isSample);
  return [
    "",
    "/for-brands",
    "/for-influencers",
    "/influencers",
    "/instagram-influencers",
    "/brands",
    "/campaigns",
    "/about",
    "/contact",
    ...people.map((p) => `/influencers/${p.slug}`),
  ].map((x) => ({ url: base + (x || "/") }));
}
