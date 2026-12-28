import { redirect } from "next/navigation";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForBrand } from "@/lib/portal-data";
import { paymentNo } from "@/lib/flow";
import { day, plural, rupees } from "@/lib/format";
import { perSlot, RANGES, readPeriod, slots, sum, within } from "@/lib/metrics";
import { BrandPayBadge, Empty, Figures, PageHead, paged, Pager, Panel } from "@/components/bits";
import { Trend } from "@/components/charts";
import { PaymentTable } from "@/components/lists";
import { transactionsOf } from "@/components/brand-parts";
import { Filters } from "@/components/ui";
import Link from "next/link";
export const metadata = { title: "Transactions" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    q = await searchParams,
    period = readPeriod(q),
    text = (q.q ?? "").toLowerCase();
  if (!s.modules.deals || !s.brandLogin.seeMoney) redirect("/partner");
  const deals = await dealsForBrand(me.brandId!),
    live = deals.filter((d) => d.live),
    all = transactionsOf(deals),
    list = all.filter(
      (p) =>
        within(period, p.paidOn) &&
        (!q.campaign || String(p.dealId) === q.campaign) &&
        (!text || `${paymentNo(p.id)} ${p.title} ${p.reference}`.toLowerCase().includes(text)),
    ),
    at = paged(list, q),
    open = live.filter((d) => d.left > 0).sort((a, b) => (a.payBy ?? "9999").localeCompare(b.payBy ?? "9999")),
    late = open.filter((d) => d.payState === "overdue"),
    axis = slots(period, all.map((p) => p.paidOn).sort()[0]);
  return (
    <>
      <PageHead title="Transactions" note="You pay us outside the app. We record it here after it arrives." />
      <Figures
        items={[
          { label: "Total spending", value: rupees(sum(live, (d) => d.total)), note: plural(live.length, "confirmed campaign") },
          { label: "Paid", value: rupees(sum(live, (d) => d.paid)) },
          { label: "Outstanding", value: rupees(sum(open, (d) => d.left)), note: plural(open.length, "campaign") },
          {
            label: "Late",
            value: rupees(sum(late, (d) => d.left)),
            bad: late.length > 0,
            note: late.length ? plural(late.length, "campaign") : "Nothing is late",
          },
        ]}
      />
      {open.length > 0 && (
        <Panel flush className="mt-4" title="Still to pay">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th className="right">Price</th>
                <th className="right">Paid</th>
                <th className="right">Left</th>
                <th>Pay by</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {open.map((d) => (
                <tr key={d.id}>
                  <td className="lead">
                    <Link className="open" href={`/partner/deals/${d.id}`}>
                      {d.title}
                    </Link>
                  </td>
                  <td data-label="Price" className="right num">
                    {rupees(d.total)}
                  </td>
                  <td data-label="Paid" className="right num">
                    {rupees(d.paid)}
                  </td>
                  <td data-label="Left" className="right num font-semibold">
                    {rupees(d.left)}
                  </td>
                  <td data-label="Pay by" className="num whitespace-nowrap">
                    {day(d.payBy) || "No date"}
                  </td>
                  <td data-label="Status">
                    <BrandPayBadge state={d.payState} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <div className="mt-6">
        <Filters
          dates
          search="Search by number, campaign or reference"
          selects={[
            { name: "range", label: "Period", first: "Last 12 months", options: RANGES },
            {
              name: "campaign",
              label: "Any campaign",
              options: deals.filter((d) => d.payments.length).map((d) => ({ value: d.id, label: d.title })),
            },
          ]}
        />
      </div>
      {all.length > 0 && (
        <Panel
          className="mb-4"
          title="Paid over time"
          note={`${period.label}: ${rupees(sum(list, (p) => (p.back ? -p.amount : p.amount)))}`}
        >
          <Trend
            money
            label="What you paid over time"
            labels={axis.map((x) => x.name)}
            series={[
              {
                name: "Paid",
                values: perSlot(
                  axis,
                  list.map((p) => ({ on: p.paidOn, value: p.back ? -p.amount : p.amount })),
                ).map((v) => Math.max(v, 0)),
              },
            ]}
            height={190}
          />
        </Panel>
      )}
      <Panel flush title="All transactions">
        {at.total ? (
          <>
            <PaymentTable kind left empty="" rows={at.rows} />
            <Pager at={at} path="/partner/transactions" q={q} />
          </>
        ) : (
          <Empty title={all.length ? "Nothing in this period" : "No transactions yet"}>
            Payments show up here after we receive and record them.
          </Empty>
        )}
      </Panel>
    </>
  );
}
