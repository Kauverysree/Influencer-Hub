import { redirect } from "next/navigation";
import { publicPeople } from "@/lib/public-people";
import { getMe } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { needWebsite } from "@/lib/site-nav";
import { Directory } from "@/components/web/directory";
import { More } from "@/components/web/parts";
export const metadata = { title: "Our influencers", description: "Search influencers by category, city, language and follower count." };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  if (!(await getSettings()).modules.website && (await getMe())?.portal === "brand") redirect("/partner/influencers");
  await needWebsite();
  return (
    <>
      <header className="w-wrap w-title">
        <h1 className="w-h1">
          Our <em>influencers</em>
        </h1>
        <div>
          <p className="w-lead">People we know and speak to. Pick the ones you like and send us one request.</p>
          <More href="/instagram-influencers">Only Instagram influencers</More>
        </div>
      </header>
      <Directory all={await publicPeople()} q={await searchParams} path="/influencers" />
    </>
  );
}
