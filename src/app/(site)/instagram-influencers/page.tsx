import { publicPeople } from "@/lib/public-people";
import { needWebsite } from "@/lib/site-nav";
import { Directory } from "@/components/web/directory";
import { InstaMark, More } from "@/components/web/parts";
export const metadata = {
  title: "Instagram influencers",
  description: "Instagram creators by category, city and follower count, with their profile and engagement.",
};
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await needWebsite();
  /* the same people, counted by their Instagram account alone */
  const all = (await publicPeople())
    .filter((p) => p.instagram)
    .map((p) => ({ ...p, followers: p.instagram!.followers, engagement: Math.round(p.instagram!.engagement * 10) / 10 }));
  return (
    <>
      <header className="w-wrap w-title w-title-insta">
        <h1 className="w-h1 w-creator">
          <InstaMark />
          Instagram influencers
        </h1>
        <div>
          <p className="w-lead">Follower counts and engagement on this page are for Instagram only.</p>
          <More href="/influencers">Every platform</More>
        </div>
      </header>
      <Directory all={all} q={await searchParams} path="/instagram-influencers" skip={["platform"]} />
    </>
  );
}
