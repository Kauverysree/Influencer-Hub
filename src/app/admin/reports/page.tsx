import Link from "next/link";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { plural, rupees } from "@/lib/format";
import { groupBy } from "@/lib/reporting";
import { campaignDay, perSlot, RANGES, readPeriod, slots, sum, within } from "@/lib/metrics";
import { Empty, Figures, PageHead, Panel } from "@/components/bits";
import { Split, Trend } from "@/components/charts";
import { Filters } from "@/components/ui";
export const metadata = { title: "Reports" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePerm("reports.view"),
    q = await searchParams,
    period = readPeriod(q),
    money = can(me, "money.view"),
    every = await allDeals(),
    m = await getMasters(),
    s = await getSettings();
  const deals = every.filter((d) => within(period, campaignDay(d))),
    live = deals.filter((d) => d.live),
    lost = deals.filter((d) => d.cancelled).length,
    decided = live.length + lost,
    axis = slots(period, every.map(campaignDay).sort()[0]);
  const files = [
    ["influencers", "Influencers", "influencers.view"],
    ["brands", "Brands", "brands.view"],
    ["requests", "Requests", "requests.manage"],
    ["campaigns", "Campaigns", "deals.view"],
    ["payments", "Payments", "money.view"],
  ].filter(([, , p]) => can(me, p));
  const top = (by: "influencer" | "brand") => {
    const rows = groupBy(deals, by).slice(0, 10);
    return (
      <Panel flush title={by === "brand" ? "Top brands" : "Top influencers"}>
        {rows.length ? (
          <table className="grid-table">
            <thead>
              <tr>
                <th>{by === "brand" ? "Brand" : "Influencer"}</th>
                <th className="right">Campaigns</th>
                <th className="right">Value</th>
                <th className="right">Commission</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="lead">
                    <Link href={`/admin/${by}s/${r.id}`} className="open">
                      {r.name}
                    </Link>
                  </td>
                  <td data-label="Campaigns" className="right num">
                    {r.deals.size}
                  </td>
                  <td data-label="Value" className="right num">
                    {rupees(r.billed)}
                  </td>
                  <td data-label="Commission" className="right num">
                    {rupees(r.commission)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty title="No confirmed campaigns in this period" />
        )}
      </Panel>
    );
  };
  const stages = m.items
    .filter((x) => x.type === "deal_stage")
    .map((x) => ({
      name: x.name,
      color: x.color ?? "#D0CBDD",
      value: deals.filter((d) => d.stageId === x.id).length,
      href: `/admin/deals?view=list&stage=${x.id}`,
    }))
    .filter((x) => x.value);
  return (
    <>
      <PageHead title="Reports" note={`${period.label}, by the day a campaign starts. Confirmed and finished campaigns only.`} />
      <Filters dates selects={[{ name: "range", label: "Period", first: "Last 12 months", options: RANGES }]} />
      {money && s.modules.deals && (
        <>
          <Figures
            items={[
              { label: "Value of campaigns", value: rupees(sum(live, (d) => d.totals.total)), note: plural(live.length, "campaign") },
              { label: "Your commission", value: rupees(sum(live, (d) => d.totals.commission)) },
              { label: "Influencers get", value: rupees(sum(live, (d) => d.totals.influencerTotal)) },
              {
                label: "Campaigns won",
                value: decided ? `${Math.round((live.length / decided) * 100)}%` : "None yet",
                note: decided ? `${live.length} of ${decided} decided` : undefined,
              },
            ]}
          />
          <Panel
            className="mt-4"
            title={
              <>
                Value and commission <em>over time</em>
              </>
            }
          >
            <Trend
              money
              label="Value of confirmed campaigns and commission"
              labels={axis.map((x) => x.name)}
              series={[
                {
                  name: "Value of campaigns",
                  values: perSlot(
                    axis,
                    live.map((d) => ({ on: campaignDay(d), value: d.totals.total })),
                  ),
                },
                {
                  name: "Your commission",
                  values: perSlot(
                    axis,
                    live.map((d) => ({ on: campaignDay(d), value: d.totals.commission })),
                  ),
                },
              ]}
              height={260}
            />
          </Panel>
          <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
            {top("influencer")}
            {top("brand")}
          </div>
        </>
      )}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {s.modules.deals && (
          <Panel
            title={
              <>
                Campaigns <em>by stage</em>
              </>
            }
          >
            {stages.length ? <Split parts={stages} /> : <p className="text-soft">No campaigns in this period.</p>}
          </Panel>
        )}
        <Panel
          title={
            <>
              Download <em>for Excel</em>
            </>
          }
          note="Keep a copy every month."
        >
          <div className="flex flex-wrap gap-2">
            {files.map(([k, l]) => (
              <a key={k} href={`/api/export/${k}`} className="btn btn-line">
                {l}
              </a>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
