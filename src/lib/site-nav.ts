import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema as t } from "@/db";
import { cached } from "./cache";
import { whatsappLink } from "./format";
import { getMe, homeOf } from "./session";
import { getSettings, joinKinds } from "./settings";

/** What the top and the bottom of every public page need. */
export async function getSiteNav() {
  const s = await getSettings();
  if (!(await cached("someone", async () => (await db.select({ id: t.user.id }).from(t.user).limit(1)).length > 0))) redirect("/setup");
  const me = await getMe(),
    site = s.modules.website;
  const pages = await cached(
    "pages",
    () =>
      db
        .select({ id: t.sitePages.id, slug: t.sitePages.slug, title: t.sitePages.title, place: t.sitePages.place })
        .from(t.sitePages)
        .where(eq(t.sitePages.visible, true))
        .orderBy(asc(t.sitePages.sort)),
    true,
  );
  const links = [
    ...(site
      ? [
          { href: "/", label: "Home" },
          { href: "/for-brands", label: "For brands" },
          { href: "/for-influencers", label: "For influencers" },
          ...(s.website.showBrands ? [{ href: "/brands", label: "Our brands" }] : []),
          { href: "/influencers", label: "Our influencers" },
          ...(s.website.showWork ? [{ href: "/campaigns", label: "Campaigns" }] : []),
          { href: "/about", label: "About us" },
        ]
      : []),
    ...pages.filter((p) => p.place === "menu").map((p) => ({ href: `/p/${p.slug}`, label: p.title })),
    ...(site ? [{ href: "/contact", label: "Contact" }] : []),
  ];
  const account = me ? { href: homeOf(me), label: "My account" } : { href: "/login", label: "Sign in" };
  return { s, me, site, pages, links, account, kinds: joinKinds(s), wa: whatsappLink(s.contact.whatsapp) };
}
/** The pages of the public website exist only while that part of the app is on. */
export async function needWebsite() {
  const s = await getSettings();
  if (!s.modules.website) redirect((await getMe()) ? homeOf((await getMe())!) : "/login");
  return s;
}
