import Link from "next/link";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForBrand, requestsForBrand } from "@/lib/portal-data";
import { BRAND_PAY } from "@/lib/config";
import { notesFor } from "@/lib/shell-data";
import { plural, rupees, dayOf } from "@/lib/format";
import { byKind, campaignDay, countRequests, GROUP_COLORS, perSlot, RANGES, readPeriod, slots, sum, within } from "@/lib/metrics";
import { Empty, Figures, PageHead, Panel } from "@/components/bits";
import { HBars, Split, Trend } from "@/components/charts";
import { PaymentTable } from "@/components/lists";
import { BrandWork, transactionsOf } from "@/components/brand-parts";
import { Filters } from "@/components/ui";
export const metadata = { title: "Dashboard" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    on = s.modules.deals,
    money = on && s.brandLogin.seeMoney,
    ask = s.modules.requests,
    period = readPeriod(await searchParams);
  const [every, asked, notes] = await Promise.all([
    on ? dealsForBrand(me.brandId!) : [],
    ask ? requestsForBrand(me.brandId!) : [],
    notesFor(me.id),
  ]);
  const deals = every.filter((d) => within(period, campaignDay(d))),
    requests = asked.filter((r) => within(period, dayOf(r.createdAt))),
    n = countRequests(requests),
    live = deals.filter((d) => d.live);
  const check = every.filter((d) => !d.cancelled).flatMap((d) => d.items.filter((i) => i.post === "shared").map((i) => ({ i, d }))),
    questions = asked.filter((r) => r.state === "info");
  const all = transactionsOf(every),
    pays = all.filter((p) => within(period, p.paidOn)),
    axis = slots(period, [...every.map(campaignDay), ...asked.map((r) => dayOf(r.createdAt))].sort()[0]),
    names = axis.map((x) => x.name);
  const nowLive = every.filter((d) => d.live),
    late = nowLive.filter((d) => d.payState === "overdue"),
    left = sum(nowLive, (d) => d.left);
  const states = (Object.keys(BRAND_PAY) as (keyof typeof BRAND_PAY)[])
    .map((k) => ({
      name: BRAND_PAY[k].label,
      color: { not_due: "#D0CBDD", pending: "#F6B795", partial: "#FAD6BE", paid: "#93D7AE", overdue: "#F3A6B9", cancelled: "#E2DEEA" }[k],
      value: deals.filter((d) => d.payState === k).length,
      href: "/partner/deals",
    }))
    .filter((x) => x.value);
  return (
    <>
      <PageHead
        title={
          <>
            Your <em>dashboard</em>
          </>
        }
        note={period.label}
      >
        {ask && s.brandLogin.canRequest && (
          <>
            <Link href="/partner/influencers" className="btn btn-line">
              Find influencers
            </Link>
            <Link href="/partner/requests/new" className="btn btn-main">
              New request
            </Link>
          </>
        )}
      </PageHead>
      <Filters dates selects={[{ name: "range", label: "Period", first: "Last 12 months", options: RANGES }]} />
      {questions.length > 0 && (
        <p className="note mb-4">
          {questions.length === 1
            ? "We have a question about one of your requests."
            : `We have questions about ${questions.length} of your requests.`}{" "}
          <Link className="link !text-inherit" href={questions.length === 1 ? `/partner/requests/${questions[0].id}` : "/partner/requests"}>
            Answer now
          </Link>
        </p>
      )}
      {money && (
        <Figures
          className="mb-4"
          items={[
            {
              label: "Spending",
              value: rupees(sum(live, (d) => d.total)),
              note: `${plural(live.length, "confirmed campaign")} in this period`,
              href: "/partner/deals",
            },
            {
              label: "Paid",
              value: rupees(sum(pays, (p) => (p.back ? -p.amount : p.amount))),
              note: "In this period",
              href: "/partner/transactions",
            },
            {
              label: "Outstanding, today",
              value: rupees(left),
              note: late.length ? <span className="font-medium text-bad">{plural(late.length, "payment")} late</span> : "Nothing is late",
              href: "/partner/transactions",
            },
            {
              label: "Posts approved",
              value: `${deals.flatMap((d) => d.items).filter((i) => i.post === "approved").length} of ${deals.flatMap((d) => d.items).length}`,
              href: "/partner/deals",
            },
          ]}
        />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="space-y-4">
          {on && (
            <Panel
              flush
              title={
                <>
                  Posts for you <em>to check</em>
                </>
              }
              action={check.length > 0 && <span className="num text-soft">{check.length}</span>}
            >
              <div className="rows">
                {check.map(({ i, d }) => (
                  <BrandWork key={i.id} i={i} title={d.title} canCheck={s.brandLogin.canApprove} money={false} />
                ))}
                {!check.length && <Empty title="No posts to check">You get a notification when one is ready.</Empty>}
              </div>
            </Panel>
          )}
          {money && (
            <Panel
              title={
                <>
                  Spending <em>by month</em>
                </>
              }
              action={
                <Link className="link text-[0.875rem]" href="/partner/transactions">
                  See transactions
                </Link>
              }
            >
              <Trend
                money
                label="What you paid over time"
                labels={names}
                series={[
                  {
                    name: "Paid",
                    values: perSlot(
                      axis,
                      pays.map((p) => ({ on: p.paidOn, value: p.back ? -p.amount : p.amount })),
                    ).map((v) => Math.max(v, 0)),
                  },
                ]}
                height={210}
              />
            </Panel>
          )}
          {money && (
            <Panel
              title={
                <>
                  Spending <em>by campaign</em>
                </>
              }
            >
              {live.length ? (
                <HBars
                  money
                  label="Campaigns by value"
                  rows={[...live]
                    .sort((a, b) => b.total - a.total)
                    .slice(0, 6)
                    .map((d) => ({
                      name: d.title,
                      value: d.total,
                      href: `/partner/deals/${d.id}`,
                      note: `${d.items.filter((i) => i.post === "approved").length} of ${plural(d.items.length, "post")}`,
                    }))}
                />
              ) : (
                <p className="text-soft">No confirmed campaigns in this period.</p>
              )}
            </Panel>
          )}
          <Panel
            flush
            title={
              <>
                Recent <em>news</em>
              </>
            }
          >
            <ul className="rows">
              {notes.slice(0, 6).map((x) => (
                <li key={x.id}>
                  <Link href={x.link || "/partner"} className="block px-4 py-2.5 hover:bg-page md:px-5">
                    {x.title}
                    <span className="block text-[0.875rem] text-soft">{x.at}</span>
                  </Link>
                </li>
              ))}
              {!notes.length && <li className="px-4 py-5 text-soft md:px-5">Nothing yet.</li>}
            </ul>
          </Panel>
        </div>
        <div className="space-y-4">
          {ask && (
            <Panel title="Requests" action={<b className="title num text-lg">{n.total}</b>}>
              <Split
                parts={[
                  { name: "Pending", value: n.pending, color: GROUP_COLORS.pending, href: "/partner/requests?group=pending" },
                  { name: "Approved", value: n.approved, color: GROUP_COLORS.approved, href: "/partner/requests?group=approved" },
                  {
                    name: "Rejected or taken back",
                    value: n.rejected,
                    color: GROUP_COLORS.rejected,
                    href: "/partner/requests?group=rejected",
                  },
                ]}
              />
              {requests.length > 0 && (
                <div className="mt-4 border-t border-line pt-4">
                  <p className="mb-3 text-[0.875rem] text-soft">Requests sent over time</p>
                  <Trend
                    kind="line"
                    label="Requests sent over time"
                    labels={names}
                    series={[
                      {
                        name: "Requests",
                        values: perSlot(
                          axis,
                          requests.map((r) => ({ on: dayOf(r.createdAt) })),
                        ),
                      },
                    ]}
                    height={120}
                  />
                </div>
              )}
            </Panel>
          )}
          {on && (
            <Panel title="Campaigns" action={<b className="title num text-lg">{deals.length}</b>}>
              <Split
                parts={byKind(deals)
                  .filter((k) => k.kind !== "lost" || k.value)
                  .map((k) => ({ ...k, href: "/partner/deals" }))}
              />
            </Panel>
          )}
          {money && states.length > 0 && (
            <Panel
              title={
                <>
                  Payment <em>status</em>
                </>
              }
            >
              <Split parts={states} />
            </Panel>
          )}
        </div>
      </div>
      {money && (
        <Panel
          flush
          className="mt-4"
          title={
            <>
              Recent <em>transactions</em>
            </>
          }
          action={
            <Link className="link text-[0.875rem]" href="/partner/transactions">
              See all
            </Link>
          }
        >
          <PaymentTable kind left empty="Payments show up here after we receive and record them." rows={all.slice(0, 5)} />
        </Panel>
      )}
    </>
  );
}
