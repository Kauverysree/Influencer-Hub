import { publicPeople } from "@/lib/public-people";
import { getSettings } from "@/lib/settings";
import { requirePortal } from "@/lib/session";
import { plural } from "@/lib/format";
import { Empty, PageHead, paged, Pager } from "@/components/bits";
import { InfluencerCard } from "@/components/site-parts";
import { PickBar } from "@/components/site";
import { findInfluencers } from "@/lib/find";
import { Filters } from "@/components/ui";
export const metadata = { title: "Find influencers" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requirePortal("brand");
  const q = await searchParams,
    s = await getSettings(),
    { list, selects } = await findInfluencers(await publicPeople(), q),
    at = paged(list, q, 24),
    ask = s.modules.requests && s.brandLogin.canRequest;
  return (
    <>
      <PageHead
        title="Find influencers"
        note={
          ask
            ? "Add the people you like to your list, then send one request. We check their dates and price for you."
            : plural(list.length, "influencer")
        }
      />
      <Filters search="Search by name, niche or city" selects={selects} />
      {at.total ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
            {at.rows.map((p, i) => (
              <InfluencerCard key={p.id} p={p} href={`/partner/influencers/${p.slug}`} pick={ask} eager={i < 4} />
            ))}
          </div>
          <div className="mt-4">
            <Pager at={at} path="/partner/influencers" q={q} />
          </div>
        </>
      ) : (
        <div className="panel">
          <Empty title="No one matches these filters">Try fewer filters, or send a request and we will suggest someone.</Empty>
        </div>
      )}
      {ask && <PickBar portal href="/partner/requests/new" />}
    </>
  );
}
