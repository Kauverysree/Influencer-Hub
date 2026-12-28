import Link from "next/link";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { can, requirePerm } from "@/lib/session";
import { BRAND_PAY, PAY_STATE } from "@/lib/config";
import { campaignNo, paymentNo } from "@/lib/flow";
import { day, plural, rupees } from "@/lib/format";
import { allPayments, campaignDay, moneyNow, perSlot, RANGES, readPeriod, slots, sum, within } from "@/lib/metrics";
import { BrandPayBadge, Empty, Figures, PageHead, paged, Pager, Panel, PayBadge, Tabs } from "@/components/bits";
import { Avatar, Logo } from "@/components/avatar";
import { HBars, Split, Trend } from "@/components/charts";
import { PaymentTable } from "@/components/lists";
import { Filters } from "@/components/ui";
export const metadata = { title: "Payment tracking" };
type Q = Record<string, string | undefined>;
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  const me = await requirePerm("money.view"),
    q = await searchParams,
    m = await getMasters(),
    tab = ["in", "out", "all"].includes(q.tab ?? "") ? q.tab! : "overview",
    text = (q.q ?? "").toLowerCase(),
    hit = (...x: string[]) => !text || x.join(" ").toLowerCase().includes(text);
  const deals = await allDeals(),
    now = moneyNow(deals),
    period = readPeriod(q),
    money = deals.filter((d) => d.live || d.hasMoney);
  const tabs = (
    <Tabs
      now={tab}
      items={[
        { key: "overview", label: "Overview", href: "/admin/payments" },
        { key: "in", label: "From brands", count: now.owing.length, href: "/admin/payments?tab=in" },
        { key: "out", label: "To influencers", count: now.people.length, href: "/admin/payments?tab=out" },
        { key: "all", label: "Transactions", href: "/admin/payments?tab=all" },
      ]}
    />
  );
  const head = (
    <PageHead
      title={
        <>
          Payment <em>tracking</em>
        </>
      }
      note="A record of who has paid and who is still waiting. No money moves through this app."
    >
      {can(me, "reports.view") && (
        <a
          href={`/api/export/payments?${new URLSearchParams(Object.entries(q).filter((x): x is [string, string] => !!x[1] && ["range", "from", "to"].includes(x[0])))}`}
          className="btn btn-line"
        >
          Download for Excel
        </a>
      )}
    </PageHead>
  );

  if (tab === "in") {
    const list = money
        .filter(
          (d) =>
            (!q.state || d.brandState === q.state) &&
            (!q.brand || String(d.brandId) === q.brand) &&
            hit(d.title, d.brand.name, campaignNo(d.id)),
        )
        .sort(
          (a, b) =>
            Number(b.totals.toCollect > 0 && b.live) - Number(a.totals.toCollect > 0 && a.live) ||
            (a.paymentDueOn ?? "9999").localeCompare(b.paymentDueOn ?? "9999"),
        ),
      at = paged(list, q);
    const brands = [...new Map(money.map((d) => [d.brandId, d.brand.name]))]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return (
      <>
        {head}
        {tabs}
        <Filters
          search="Search by brand or campaign"
          selects={[
            { name: "state", label: "Any status", options: Object.entries(BRAND_PAY).map(([value, x]) => ({ value, label: x.label })) },
            { name: "brand", label: "Any brand", options: brands },
          ]}
        />
        <div className="panel">
          {at.total ? (
            <>
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Brand</th>
                    <th>Campaign</th>
                    <th className="right">Price</th>
                    <th className="right">Received</th>
                    <th className="right">Still owes</th>
                    <th>Due</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {at.rows.map((d) => (
                    <tr key={d.id}>
                      <td className="lead">
                        <span className="flex items-center gap-3">
                          <Logo name={d.brand.name} logo={d.brand.logo} size={34} />
                          <Link className="open" href={`/admin/brands/${d.brandId}?tab=payments`}>
                            {d.brand.name}
                          </Link>
                        </span>
                      </td>
                      <td data-label="Campaign">
                        <Link className="open" href={`/admin/deals/${d.id}#payments`}>
                          {d.title}
                        </Link>
                      </td>
                      <td data-label="Price" className="right num">
                        {rupees(d.totals.total)}
                      </td>
                      <td data-label="Received" className="right num">
                        {rupees(d.totals.received)}
                      </td>
                      <td data-label="Still owes" className="right num font-semibold">
                        {d.live ? rupees(Math.max(d.totals.toCollect, 0)) : ""}
                      </td>
                      <td data-label="Due" className="num whitespace-nowrap">
                        {day(d.paymentDueOn) || "No date"}
                      </td>
                      <td data-label="Status">
                        <BrandPayBadge state={d.brandState} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager at={at} path="/admin/payments" q={q} />
            </>
          ) : (
            <Empty title="Nothing matches">Confirmed campaigns show up here with what the brand has paid.</Empty>
          )}
        </div>
      </>
    );
  }
  if (tab === "out") {
    const list = money
        .flatMap((d) => d.people.map((p) => ({ ...p, d })))
        .filter((p) => (!q.state || p.state === q.state) && hit(p.name, p.d.title, campaignNo(p.d.id)))
        .sort(
          (a, b) =>
            Number(["paid", "cancelled"].includes(a.state)) - Number(["paid", "cancelled"].includes(b.state)) ||
            (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"),
        ),
      at = paged(list, q);
    return (
      <>
        {head}
        {tabs}
        <Filters
          search="Search by influencer or campaign"
          selects={[
            { name: "state", label: "Any status", options: Object.entries(PAY_STATE).map(([value, x]) => ({ value, label: x.label })) },
          ]}
        />
        <div className="panel">
          {at.total ? (
            <>
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Influencer</th>
                    <th>Campaign</th>
                    <th className="right">Agreed</th>
                    <th className="right">Paid</th>
                    <th className="right">Left</th>
                    <th>Pay by</th>
                    <th>Status</th>
                    <th>Brand</th>
                  </tr>
                </thead>
                <tbody>
                  {at.rows.map((p) => (
                    <tr key={`${p.d.id}-${p.influencerId}`}>
                      <td className="lead">
                        <span className="flex items-center gap-3">
                          <Avatar name={p.name} photo={p.photo} size={34} />
                          <Link className="open" href={`/admin/influencers/${p.influencerId}?tab=payments`}>
                            {p.name}
                          </Link>
                        </span>
                      </td>
                      <td data-label="Campaign">
                        <Link className="open" href={`/admin/deals/${p.d.id}#payments`}>
                          {p.d.title}
                        </Link>
                      </td>
                      <td data-label="Agreed" className="right num">
                        {rupees(p.due)}
                      </td>
                      <td data-label="Paid" className="right num">
                        {rupees(p.paid)}
                      </td>
                      <td data-label="Left" className="right num font-semibold">
                        {rupees(Math.max(p.balance, 0))}
                      </td>
                      <td data-label="Pay by" className="num whitespace-nowrap">
                        {day(p.dueOn) || "No date"}
                      </td>
                      <td data-label="Status">
                        <PayBadge state={p.state} />
                      </td>
                      <td data-label="Brand" className="text-soft">
                        {p.d.totals.toCollect <= 0 ? "Has paid" : p.d.totals.received > 0 ? "Paid part" : "Has not paid"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager at={at} path="/admin/payments" q={q} />
            </>
          ) : (
            <Empty title="Nothing matches">Influencers in confirmed campaigns show up here with what they are owed.</Empty>
          )}
        </div>
      </>
    );
  }
  if (tab === "all") {
    const list = deals
        .flatMap((d) =>
          d.records.map((p) => ({
            p,
            d,
            who: p.direction !== "out" ? d.brand.name : (d.people.find((x) => x.influencerId === p.influencerId)?.name ?? ""),
          })),
        )
        .filter(
          ({ p, d, who }) =>
            within(period, p.paidOn) &&
            (!q.type || p.direction === q.type) &&
            (!q.checked || String(!!p.verifiedAt) === q.checked) &&
            hit(paymentNo(p.id), d.title, who, p.reference, p.note),
        )
        .sort((a, b) => b.p.paidOn.localeCompare(a.p.paidOn) || b.p.id - a.p.id),
      at = paged(list, q);
    const kept = list.filter((x) => !x.p.removedAt),
      total = (k: string) =>
        sum(
          kept.filter((x) => x.p.direction === k),
          (x) => x.p.amount,
        );
    return (
      <>
        {head}
        {tabs}
        <Filters
          dates
          search="Search by number, name or reference"
          selects={[
            { name: "range", label: "Period", first: "Last 12 months", options: RANGES },
            {
              name: "type",
              label: "In and out",
              options: [
                { value: "in", label: "From brands" },
                { value: "out", label: "To influencers" },
                { value: "back", label: "Returned to brands" },
              ],
            },
            {
              name: "checked",
              label: "Checked or not",
              options: [
                { value: "true", label: "Checked with bank" },
                { value: "false", label: "Not checked yet" },
              ],
            },
          ]}
        />
        <Panel
          flush
          title={plural(at.total, "transaction")}
          note={`${period.label}. Received ${rupees(total("in"))}, paid out ${rupees(total("out"))}${total("back") ? `, returned ${rupees(total("back"))}` : ""}.`}
        >
          <PaymentTable
            kind
            who="From or to"
            empty="Nothing was recorded in this period."
            rows={at.rows.map(({ p, d, who }) => ({
              id: p.id,
              paidOn: p.paidOn,
              amount: p.amount,
              title: d.title,
              href: `/admin/deals/${d.id}#payments`,
              who,
              kind: p.direction === "in" ? "Received" : p.direction === "out" ? "Paid out" : "Returned",
              method: m.name(p.methodId),
              reference: p.reference,
              verified: !!p.verifiedAt,
              removed: p.removedAt ? p.removedBy : undefined,
            }))}
          />
          <Pager at={at} path="/admin/payments" q={q} />
        </Panel>
      </>
    );
  }
  const pays = allPayments(deals).filter((p) => within(period, p.paidOn)),
    dir = (k: string) => pays.filter((p) => p.direction === k),
    axis = slots(period, deals.map(campaignDay).sort()[0]),
    over = (k: string) =>
      perSlot(
        axis,
        dir(k).map((p) => ({ on: p.paidOn, value: p.amount })),
      );
  const back = over("back"),
    got = over("in").map((v, i) => Math.max(v - back[i], 0)),
    out = over("out"),
    unchecked = pays.filter((p) => !p.verifiedAt).length;
  const byBrand = [...Map.groupBy(now.owing, (d) => d.brandId)]
    .map(([id, l]) => ({ name: l[0].brand.name, value: sum(l, (d) => d.totals.toCollect), href: `/admin/payments?tab=in&brand=${id}` }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  const states = (Object.keys(PAY_STATE) as (keyof typeof PAY_STATE)[])
    .map((k) => ({
      name: PAY_STATE[k].label,
      color: {
        not_initiated: "#D0CBDD",
        pending_approval: "#F6B795",
        approved: "#A3CBF5",
        processing: "#7CCFB4",
        partial: "#FAD6BE",
        paid: "#93D7AE",
        overdue: "#F3A6B9",
        cancelled: "#E2DEEA",
      }[k],
      value: money.flatMap((d) => d.people).filter((p) => p.state === k).length,
      href: `/admin/payments?tab=out&state=${k}`,
    }))
    .filter((x) => x.value);
  return (
    <>
      {head}
      {tabs}
      <Filters dates selects={[{ name: "range", label: "Period", first: "Last 12 months", options: RANGES }]} />
      <Figures
        items={[
          {
            label: "Received from brands",
            value: rupees(sum(dir("in"), (p) => p.amount) - sum(dir("back"), (p) => p.amount)),
            note: period.label,
          },
          { label: "Paid to influencers", value: rupees(sum(dir("out"), (p) => p.amount)), note: period.label },
          {
            label: "Brands still owe, today",
            value: rupees(now.toCollect),
            note: now.overdueIn ? <span className="font-medium text-bad">{rupees(now.overdueIn)} is late</span> : "Nothing is late",
            href: "/admin/payments?tab=in",
          },
          {
            label: "To pay influencers, today",
            value: rupees(now.toPay),
            note: now.overdueOut ? <span className="font-medium text-bad">{rupees(now.overdueOut)} is late</span> : "Nothing is late",
            href: "/admin/payments?tab=out",
          },
        ]}
      />
      {unchecked > 0 && (
        <p className="note mt-4">
          {plural(unchecked, "payment")} in this period {unchecked === 1 ? "is" : "are"} recorded but not compared with the bank yet.{" "}
          <Link className="link !text-inherit" href="/admin/payments?tab=all&checked=false">
            See them
          </Link>
        </p>
      )}
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel title={axis.length && axis[0].name.match(/\d$/) && !axis[0].name.match(/^\d/) ? "By month" : "Over time"}>
          <Trend
            money
            label="Received from brands and paid to influencers"
            labels={axis.map((x) => x.name)}
            series={[
              { name: "Received from brands", values: got },
              { name: "Paid to influencers", values: out },
            ]}
            height={250}
          />
        </Panel>
        <div className="space-y-4">
          <Panel
            title={
              <>
                Which brands <em>still owe</em>
              </>
            }
          >
            {byBrand.length ? (
              <HBars money label="Brands by amount still owed" rows={byBrand} />
            ) : (
              <p className="text-soft">Every brand has paid.</p>
            )}
          </Panel>
          <Panel
            title={
              <>
                Influencer payments <em>by status</em>
              </>
            }
          >
            {states.length ? <Split parts={states} /> : <p className="text-soft">No confirmed campaigns yet.</p>}
          </Panel>
        </div>
      </div>
      <Panel
        flush
        className="mt-4"
        title={
          <>
            Money <em>by campaign</em>
          </>
        }
      >
        {money.length ? (
          <table className="grid-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th className="right">Brand pays</th>
                <th className="right">Received</th>
                <th className="right">Influencers get</th>
                <th className="right">Paid out</th>
                <th className="right">Commission</th>
                <th>Brand payment</th>
              </tr>
            </thead>
            <tbody>
              {money.slice(0, 12).map((d) => (
                <tr key={d.id}>
                  <td className="lead">
                    <Link className="open" href={`/admin/deals/${d.id}#payments`}>
                      {d.title}
                    </Link>
                    <span className="block text-[0.875rem] text-soft">{d.brand.name}</span>
                  </td>
                  <td data-label="Brand pays" className="right num">
                    {rupees(d.totals.total)}
                  </td>
                  <td data-label="Received" className="right num">
                    {rupees(d.totals.received)}
                  </td>
                  <td data-label="Influencers get" className="right num">
                    {rupees(d.totals.influencerTotal)}
                  </td>
                  <td data-label="Paid out" className="right num">
                    {rupees(d.totals.paidOut)}
                  </td>
                  <td data-label="Commission" className="right num">
                    {rupees(d.cancelled ? 0 : d.totals.commission)}
                  </td>
                  <td data-label="Brand payment">
                    <BrandPayBadge state={d.brandState} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty title="No confirmed campaigns yet" />
        )}
        {money.length > 12 && (
          <p className="border-t border-line px-4 py-2.5 md:px-5">
            <Link className="link" href="/admin/payments?tab=in">
              See all {money.length} campaigns
            </Link>
          </p>
        )}
      </Panel>
    </>
  );
}
