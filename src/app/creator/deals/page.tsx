import { redirect } from "next/navigation";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForInfluencer } from "@/lib/portal-data";
import { Empty, PageHead, paged, Pager, Tabs } from "@/components/bits";
import { DealCard } from "@/components/creator-parts";
export const metadata = { title: "Campaigns" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    q = await searchParams;
  if (!s.modules.deals) redirect("/creator");
  const all = (await dealsForInfluencer(me.influencerId!)).filter((d) => d.items.some((i) => i.answer === "accepted")),
    over = (d: (typeof all)[number]) => d.cancelled || d.stage.kind === "done";
  const running = all.filter((d) => !over(d)),
    past = all.filter(over),
    tab = q.tab === "past" || (!q.tab && !running.length && past.length) ? "past" : "running",
    at = paged(tab === "past" ? past : running, q, 10);
  return (
    <>
      <PageHead title="Campaigns" note="Campaigns you said yes to. New ones are under Requests." />
      <Tabs
        now={tab}
        items={[
          { key: "running", label: "Running", count: running.length, href: "/creator/deals?tab=running" },
          { key: "past", label: "Completed or cancelled", count: past.length, href: "/creator/deals?tab=past" },
        ]}
      />
      <div className="panel">
        {at.total ? (
          <>
            <div className="rows">
              {at.rows.map((d) => (
                <DealCard key={d.dealId} d={d} money={s.influencerLogin.seeMoney} />
              ))}
            </div>
            <Pager at={at} path="/creator/deals" q={q} />
          </>
        ) : (
          <Empty title={tab === "past" ? "Nothing finished yet" : "No running campaigns"}>
            When you accept a request, the office confirms the campaign and it shows up here.
          </Empty>
        )}
      </div>
    </>
  );
}
