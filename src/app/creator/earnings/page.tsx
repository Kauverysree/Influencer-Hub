import { redirect } from "next/navigation";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForInfluencer, paymentsForInfluencer } from "@/lib/portal-data";
import { PAY_STATE } from "@/lib/config";
import { campaignNo } from "@/lib/flow";
import { day, plural, rupees } from "@/lib/format";
import { perSlot, RANGES, readPeriod, slots, sum, within } from "@/lib/metrics";
import { Empty, Figures, PageHead, paged, Pager, Panel, PayBadge } from "@/components/bits";
import { Trend } from "@/components/charts";
import { PaymentTable } from "@/components/lists";
import { Filters } from "@/components/ui";
export const metadata = { title: "Earnings" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    q = await searchParams,
    period = readPeriod(q);
  if (!s.modules.deals || !s.influencerLogin.seeMoney) redirect("/creator");
  const [deals, paid] = await Promise.all([dealsForInfluencer(me.influencerId!), paymentsForInfluencer(me.influencerId!)]);
  const mine = deals.filter((d) => (d.live || d.pay.paid > 0 || d.cancelled) && d.pay.agreed > 0),
    live = mine.filter((d) => d.live),
    left = live.filter((d) => !["cancelled", "paid"].includes(d.pay.state)),
    late = left.filter((d) => d.pay.state === "overdue");
  const rows = paged(
      mine.filter((d) => !q.state || d.pay.state === q.state),
      q,
      15,
    ),
    history = paid.filter((p) => within(period, p.paidOn)),
    axis = slots(period, paid.map((p) => p.paidOn).sort()[0]);
  return (
    <>
      <PageHead title="Earnings" note="The office pays you outside the app and records it here. Something wrong? Write to the office." />
      <Figures
        items={[
          { label: "Total earned", value: rupees(sum(live, (d) => d.pay.agreed)), note: plural(live.length, "confirmed campaign") },
          { label: "Paid to you", value: rupees(sum(live, (d) => d.pay.paid)), note: plural(paid.length, "payment") },
          { label: "Still to come", value: rupees(sum(left, (d) => d.pay.left)), note: plural(left.length, "campaign") },
          {
            label: "Late",
            value: rupees(sum(late, (d) => d.pay.left)),
            bad: late.length > 0,
            note: late.length ? plural(late.length, "campaign") : "Nothing is late",
          },
        ]}
      />
      <Panel
        flush
        className="mt-4"
        title="By campaign"
        action={
          <div className="-mb-4">
            <Filters
              about="By campaign"
              selects={[
                { name: "state", label: "Any status", options: Object.entries(PAY_STATE).map(([value, x]) => ({ value, label: x.label })) },
              ]}
            />
          </div>
        }
      >
        {rows.total ? (
          <>
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Brand</th>
                  <th className="right">Agreed</th>
                  <th className="right">Paid</th>
                  <th className="right">Left</th>
                  <th>Pay by</th>
                  <th>Status</th>
                  <th>Last payment</th>
                </tr>
              </thead>
              <tbody>
                {rows.rows.map((d) => {
                  const last = paid.find((p) => p.dealId === d.dealId);
                  return (
                    <tr key={d.dealId}>
                      <td className="lead">
                        <span className="font-medium">{d.title}</span>
                        <span className="num block text-[0.875rem] text-soft">{campaignNo(d.dealId)}</span>
                      </td>
                      <td data-label="Brand">{d.brand}</td>
                      <td data-label="Agreed" className="right num">
                        {rupees(d.pay.agreed)}
                      </td>
                      <td data-label="Paid" className="right num">
                        {rupees(d.pay.paid)}
                      </td>
                      <td data-label="Left" className="right num font-semibold">
                        {rupees(d.pay.state === "cancelled" ? 0 : d.pay.left)}
                      </td>
                      <td data-label="Pay by" className="num whitespace-nowrap">
                        {day(d.pay.dueOn) || "No date yet"}
                      </td>
                      <td data-label="Status">
                        <PayBadge state={d.pay.state} />
                      </td>
                      <td data-label="Last payment" className="num">
                        {last && (
                          <span>
                            {day(last.paidOn)}
                            {last.reference && <span className="block break-all text-[0.875rem] text-soft">{last.reference}</span>}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pager at={rows} path="/creator/earnings" q={q} />
          </>
        ) : (
          <Empty title={mine.length ? "No campaign with this status" : "No earnings yet"}>
            {mine.length ? "Choose another status." : "Once a campaign you accepted is confirmed, the amount and its status show up here."}
          </Empty>
        )}
      </Panel>
      <div className="mt-6">
        <Filters dates selects={[{ name: "range", label: "Period", first: "Last 12 months", options: RANGES }]} />
      </div>
      <Panel title="Payments received" note={`${period.label}: ${rupees(sum(history, (p) => p.amount))}`}>
        <Trend
          money
          label="Payments received over time"
          labels={axis.map((x) => x.name)}
          series={[
            {
              name: "Received",
              values: perSlot(
                axis,
                history.map((p) => ({ on: p.paidOn, value: p.amount })),
              ),
            },
          ]}
        />
      </Panel>
      <Panel flush className="mt-4" title="Payment history">
        <PaymentTable empty="Payments show up here after the office records them." rows={history} />
      </Panel>
    </>
  );
}
