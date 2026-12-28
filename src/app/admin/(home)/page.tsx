import type { ReactNode } from "react";
import Link from "next/link";
import { Building2, CheckCheck, CircleAlert, Inbox, ListTodo, Megaphone, Users } from "lucide-react";
import { desc, eq, ilike, isNull, not } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { can, requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { day, plural, rupees, when, dayOf } from "@/lib/format";
import {
  allPayments,
  byKind,
  campaignDay,
  countRequests,
  GROUP_COLORS,
  KIND_NAMES,
  moneyNow,
  officeTasks,
  perSlot,
  RANGES,
  readPeriod,
  requestsIn,
  requestStates,
  slots,
  within,
} from "@/lib/metrics";
import { billable } from "@/lib/money";
import { PAY_STATE } from "@/lib/config";
import { Badge, Empty, Figures, Panel, PayBadge, statusTone } from "@/components/bits";
import { HBars, Split, Trend } from "@/components/charts";
import { Tasks } from "@/components/lists";
import { Filters } from "@/components/ui";

export const metadata = { title: "Dashboard" };
const Tile = ({ two, children }: { two?: boolean; children: ReactNode }) => (
  <span aria-hidden className={`o-tile ${two ? "o-tile-2" : ""}`}>
    {children}
  </span>
);
const Stat = ({ icon, two, note, children }: { icon: ReactNode; two?: boolean; note: string; children: ReactNode }) => (
  <span className="o-stat">
    <Tile two={two}>{icon}</Tile>
    <span>
      {children}
      <small>{note}</small>
    </span>
  </span>
);
type Q = Record<string, string | undefined>;
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  const me = await requirePortal("admin"),
    s = await getSettings(),
    m = await getMasters(),
    q = await searchParams,
    period = readPeriod(q);
  const money = can(me, "money.view") && s.modules.deals,
    seeDeals = can(me, "deals.view") && s.modules.deals,
    seeRequests = can(me, "requests.manage") && s.modules.requests;
  const seePeople = can(me, "influencers.view"),
    seeBrands = can(me, "brands.view");
  const everyDeal = seeDeals || money ? await allDeals() : [],
    kind = q.kind && q.kind in KIND_NAMES ? q.kind : "";
  const [people, brands, requests, feed, testLogins] = await Promise.all([
    seePeople
      ? db
          .select({
            id: t.influencers.id,
            status: t.influencers.status,
            visible: t.influencers.visible,
            createdAt: t.influencers.createdAt,
          })
          .from(t.influencers)
          .where(isNull(t.influencers.deletedAt))
      : [],
    seeBrands
      ? db
          .select({ id: t.brands.id, status: t.brands.status, hidden: t.brands.hidden, createdAt: t.brands.createdAt })
          .from(t.brands)
          .where(isNull(t.brands.deletedAt))
      : [],
    seeRequests ? requestsIn(period) : [],
    can(me, "activity.view")
      ? db
          .select()
          .from(t.activity)
          .where(money ? undefined : not(ilike(t.activity.summary, "%₹%")))
          .orderBy(desc(t.activity.id))
          .limit(7)
      : [],
    me.isSuper ? db.$count(t.user, eq(t.user.isSample, true)) : 0,
  ]);
  const tasks = await officeTasks(me, s, everyDeal);
  const deals = everyDeal.filter((d) => within(period, campaignDay(d)) && (!kind || d.stage.kind === kind)),
    picked = everyDeal.filter((d) => !kind || d.stage.kind === kind);
  const now = moneyNow(picked),
    pays = allPayments(picked).filter((p) => within(period, p.paidOn));
  const total = (dir: string) => pays.filter((p) => p.direction === dir).reduce((a, p) => a + p.amount, 0),
    rowsOf = (dir: string) => pays.filter((p) => p.direction === dir).map((p) => ({ on: p.paidOn, value: p.amount }));
  const firstDay = [...people, ...brands]
      .map((x) => dayOf(x.createdAt))
      .concat(everyDeal.map(campaignDay))
      .sort()[0],
    axis = slots(period, firstDay),
    names = axis.map((x) => x.name);
  const back = perSlot(axis, rowsOf("back")),
    received = perSlot(axis, rowsOf("in")).map((v, i) => Math.max(v - back[i], 0)),
    paidOut = perSlot(axis, rowsOf("out"));
  const n = countRequests(requests),
    states = requestStates(m)
      .map((x) => ({
        name: x.name,
        color: x.color,
        value: requests.filter((r) => r.state === x.state).length,
        href: `/admin/requests?state=${x.state}`,
      }))
      .filter((x) => x.value);
  const active = (l: { status: string }[]) => l.filter((x) => x.status === "active").length;
  const fresh = (l: { createdAt: Date }[]) => l.filter((x) => within(period, dayOf(x.createdAt)));
  const joined = (l: { createdAt: Date }[]) =>
    perSlot(
      axis,
      l.map((x) => ({ on: dayOf(x.createdAt) })),
    );
  const running = deals
    .filter((d) => d.live)
    .map((d) => {
      const b = billable(d.items);
      return {
        name: d.title,
        value: d.totals.total,
        posts: b.length,
        ready: b.filter((i) => i.postStatus === "approved").length,
        href: `/admin/deals/${d.id}`,
      };
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  const show =
    `?${new URLSearchParams(Object.entries(q).filter((x): x is [string, string] => !!x[1] && ["range", "from", "to"].includes(x[0])))}`.replace(
      /^\?$/,
      "",
    );
  const All = ({ href, children = "See all" }: { href: string; children?: string }) => (
    <Link href={href} className="link text-[0.875rem]">
      {children}
    </Link>
  );

  const late = tasks.filter((x) => x.late).length,
    first = tasks.find((x) => x.late) ?? tasks[0];

  return (
    <>
      {q.denied && (
        <p role="alert" className="note mb-4">
          Your login does not allow that page. Ask the super admin if you need it.
        </p>
      )}
      {testLogins > 0 && (
        <p className="note mb-4">
          Test logins with known passwords are still on.{" "}
          <Link href="/admin/settings?tab=sample" className="link !text-inherit">
            Remove the sample data
          </Link>{" "}
          before you add real people.
        </p>
      )}
      <section className="o-hero">
        <div>
          <h1 className="title">
            Your agency <em>today</em>
          </h1>
          <p className="o-hero-say">
            {tasks.length ? (
              <>
                <b>{plural(tasks.length, "thing")}</b> {tasks.length === 1 ? "needs" : "need"} your attention
                {late > 0 && (
                  <>
                    , and <b>{late}</b> {late === 1 ? "is" : "are"} late
                  </>
                )}
                .
              </>
            ) : (
              "Nothing is waiting for you."
            )}
          </p>
          <div className="o-hero-go">
            {seeDeals && can(me, "deals.edit") && (
              <Link href="/admin/deals/new" className="btn btn-main">
                New campaign
              </Link>
            )}
            {can(me, "influencers.edit") && (
              <Link href="/admin/influencers/new" className="btn btn-line">
                Add influencer
              </Link>
            )}
          </div>
        </div>
        <div className="o-deck">
          <div className="o-task">
            {first ? (
              <>
                <p>
                  <Tile>{first.late ? <CircleAlert size={20} /> : <ListTodo size={20} />}</Tile>
                  {first.late ? "Late, do this first" : "Next thing to do"}
                </p>
                <h2>{first.text}</h2>
                <p className="text-soft">{first.more}</p>
                <Link href={first.href} className="btn btn-main btn-small">
                  Open
                </Link>
              </>
            ) : (
              <>
                <p>
                  <Tile>
                    <CheckCheck size={20} />
                  </Tile>
                  All done
                </p>
                <h2>You are all caught up</h2>
                <p className="text-soft">New requests and late payments show up here.</p>
              </>
            )}
          </div>
        </div>
      </section>
      <div className="o-filter">
        <Filters
          dates
          selects={[
            { name: "range", label: "Period", first: "Last 12 months", options: RANGES },
            ...(seeDeals
              ? [
                  {
                    name: "kind",
                    label: "Campaigns",
                    first: "All campaigns",
                    options: Object.entries(KIND_NAMES).map(([value, label]) => ({ value, label: `${label} campaigns` })),
                  },
                ]
              : []),
          ]}
        />
      </div>

      <div className="o-stats grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {seeRequests && (
          <Panel
            title={
              <Stat icon={<Inbox size={20} />} note="Received in this period">
                Requests
              </Stat>
            }
            action={<b className="title num text-xl">{n.total}</b>}
          >
            <Split
              parts={[
                { name: "Pending", value: n.pending, color: GROUP_COLORS.pending, href: "/admin/requests?group=pending" },
                { name: "Approved", value: n.approved, color: GROUP_COLORS.approved, href: "/admin/requests?group=approved" },
                { name: "Rejected or taken back", value: n.rejected, color: GROUP_COLORS.rejected, href: "/admin/requests?group=rejected" },
              ]}
            />
          </Panel>
        )}
        {seeDeals && (
          <Panel
            title={
              <Stat two icon={<Megaphone size={20} />} note="Started in this period">
                Campaigns
              </Stat>
            }
            action={<b className="title num text-xl">{deals.length}</b>}
          >
            <Split
              parts={byKind(deals)
                .filter((k) => k.kind !== "lost" || k.value)
                .map((k) => ({ ...k, href: `/admin/deals?view=list&kind=${k.kind}` }))}
            />
          </Panel>
        )}
        {seeBrands && (
          <Panel
            title={
              <Stat icon={<Building2 size={20} />} note={`${fresh(brands).length} new in this period`}>
                Brands
              </Stat>
            }
            action={<b className="title num text-xl">{brands.length}</b>}
          >
            <Split
              parts={[
                {
                  name: "Active",
                  value: brands.filter((b) => b.status === "active" && !b.hidden).length,
                  color: statusTone("active"),
                  href: "/admin/brands?status=active",
                },
                {
                  name: "Waiting for approval",
                  value: brands.filter((b) => b.status === "pending").length,
                  color: "#F6B795",
                  href: "/admin/brands?status=pending",
                },
                {
                  name: "Hidden or inactive",
                  value: brands.filter((b) => b.status === "inactive" || (b.hidden && b.status === "active")).length,
                  color: "#D0CBDD",
                  href: "/admin/brands?status=off",
                },
              ]}
            />
          </Panel>
        )}
        {seePeople && (
          <Panel
            title={
              <Stat two icon={<Users size={20} />} note={`${fresh(people).length} new in this period`}>
                Influencers
              </Stat>
            }
            action={<b className="title num text-xl">{people.length}</b>}
          >
            <Split
              parts={[
                {
                  name: "Active",
                  value: active(people.filter((p) => p.visible)),
                  color: statusTone("active"),
                  href: "/admin/influencers?status=active&show=true",
                },
                {
                  name: "Waiting for approval",
                  value: people.filter((p) => p.status === "pending").length,
                  color: "#F6B795",
                  href: "/admin/influencers?status=pending",
                },
                {
                  name: "Hidden or inactive",
                  value: people.filter((p) => p.status === "inactive" || (p.status === "active" && !p.visible)).length,
                  color: "#D0CBDD",
                  href: "/admin/influencers?status=off",
                },
              ]}
            />
          </Panel>
        )}
      </div>

      {money && (
        <Figures
          className="mt-4"
          items={[
            {
              label: "Received from brands",
              value: rupees(total("in") - total("back")),
              note: `${plural(pays.filter((p) => p.direction === "in").length, "payment")} in this period`,
              href: `/admin/payments${show}`,
            },
            {
              label: "Paid to influencers",
              value: rupees(total("out")),
              note: `${plural(pays.filter((p) => p.direction === "out").length, "payment")} in this period`,
              href: `/admin/payments${show}`,
            },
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
      )}

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel
          flush
          title={
            <>
              Needs <em>your attention</em>
            </>
          }
          action={tasks.length > 0 && <span className="num text-soft">{tasks.length}</span>}
        >
          <div className="max-h-[25.5rem] overflow-y-auto">
            <Tasks items={tasks} empty="New requests, messages, posts to check and late payments show up here." />
          </div>
        </Panel>
        {money ? (
          <Panel
            title={
              <>
                Money <em>in and out</em>
              </>
            }
            action={<All href={`/admin/payments${show}`} />}
          >
            <Trend
              money
              label="Received from brands and paid to influencers"
              labels={names}
              series={[
                { name: "Received from brands", values: received },
                { name: "Paid to influencers", values: paidOut },
              ]}
              height={286}
            />
          </Panel>
        ) : (
          (seePeople || seeBrands) && (
            <Panel
              title={
                <>
                  New <em>registrations</em>
                </>
              }
            >
              <Trend
                kind="line"
                label="New brands and influencers"
                labels={names}
                series={[
                  { name: "Influencers", values: joined(people) },
                  { name: "Brands", values: joined(brands) },
                ]}
              />
            </Panel>
          )
        )}
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {money && (seePeople || seeBrands) && (
          <Panel
            title={
              <>
                New <em>registrations</em>
              </>
            }
          >
            <Trend
              kind="line"
              label="New brands and influencers"
              labels={names}
              series={[
                { name: "Influencers", values: joined(people) },
                { name: "Brands", values: joined(brands) },
              ]}
              height={190}
            />
          </Panel>
        )}
        {seeRequests && (
          <Panel
            title={
              <>
                Where <em>requests stand</em>
              </>
            }
            action={<All href="/admin/requests" />}
          >
            {states.length ? <Split parts={states} /> : <p className="text-soft">No requests in this period.</p>}
          </Panel>
        )}
        {seeDeals && (
          <Panel
            title={
              <>
                Campaign <em>performance</em>
              </>
            }
            action={<All href="/admin/deals?view=list" />}
          >
            {running.length ? (
              <HBars
                label="Confirmed campaigns by value and finished posts"
                money={money}
                rows={running.map((r) => ({
                  name: r.name,
                  href: r.href,
                  value: money ? r.value : r.ready,
                  note: `${r.ready} of ${plural(r.posts, "post")}`,
                }))}
              />
            ) : (
              <p className="text-soft">No confirmed campaigns in this period.</p>
            )}
          </Panel>
        )}
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {money && (
          <Panel
            flush
            title={
              <>
                Influencer payments <em>that are pending</em>
              </>
            }
            action={<All href="/admin/payments?tab=out" />}
          >
            {now.people.length ? (
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Influencer</th>
                    <th>Pay by</th>
                    <th>Status</th>
                    <th className="right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {now.people.slice(0, 6).map((p) => (
                    <tr key={`${p.dealId}${p.influencerId}`}>
                      <td className="lead">
                        <Link href={`/admin/deals/${p.dealId}#payments`} className="open">
                          {p.name}
                        </Link>
                        <span className="block text-[0.875rem] text-soft">{p.title}</span>
                      </td>
                      <td data-label="Pay by" className="num whitespace-nowrap">
                        {day(p.dueOn) || "No date"}
                      </td>
                      <td data-label="Status">
                        <PayBadge state={p.state} />
                      </td>
                      <td data-label="Amount" className="right num font-semibold">
                        {rupees(p.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty title="Everyone is paid">
                Influencers with money still due show up here as &ldquo;{PAY_STATE.not_initiated.label}&rdquo; until you change it.
              </Empty>
            )}
          </Panel>
        )}
        {feed.length > 0 && (
          <Panel
            flush
            title={
              <>
                Recent <em>activity</em>
              </>
            }
            action={<All href="/admin/activity" />}
          >
            <ul className="rows">
              {feed.map((h) => (
                <li key={h.id} className="px-4 py-2.5 md:px-5">
                  {h.summary}
                  <span className="block text-[0.875rem] text-soft">
                    {h.userName}, {when(h.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {!money && !feed.length && !tasks.length && <Badge>Pick a section from the menu to start</Badge>}
      </div>
    </>
  );
}
