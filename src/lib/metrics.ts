import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { db, schema as t } from "@/db";
import type { Deal } from "./campaigns";
import type { Masters } from "./masters";
import { requestGroup, requestNo } from "./flow";
import { addDays, day, dayOf, daysBetween, monthName, plural, rupees, today } from "./format";
import { can, type Me } from "./session";
import type { AppSettings } from "./settings";

/* Every figure on a dashboard is counted here from saved records. Nothing is estimated or made up. */

/* ---------- The period someone picked ---------- */
export const RANGES = [
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "fy", label: "This financial year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Choose dates" },
];
export type Period = { from: string; to: string; label: string; all: boolean };
const isDay = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export function readPeriod(q: Record<string, string | undefined>, now = today()): Period {
  const [y, m] = now.split("-").map(Number);
  if (q.range === "custom") {
    const from = isDay(q.from) ? q.from! : addDays(now, -89),
      to = isDay(q.to) && q.to! >= from ? q.to! : now > from ? now : from;
    return { from, to, label: `${day(from)} to ${day(to)}`, all: false };
  }
  if (q.range === "30d") return { from: addDays(now, -29), to: now, label: "Last 30 days", all: false };
  if (q.range === "90d") return { from: addDays(now, -89), to: now, label: "Last 90 days", all: false };
  if (q.range === "fy") return { from: `${m >= 4 ? y : y - 1}-04-01`, to: now, label: "This financial year, from 1 April", all: false };
  if (q.range === "all") return { from: "2000-01-01", to: now, label: "All time", all: true };
  return { from: new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 10), to: now, label: "Last 12 months", all: false };
}
export const within = (p: Period, d: string) => d >= p.from && (p.all || d <= p.to);

/** Cuts a period into weeks (short periods) or months, for the horizontal axis of a chart. */
export type Slot = { name: string; from: string; to: string };
export function slots(p: Period, first?: string): Slot[] {
  let from = p.all ? (first ?? addDays(p.to, -364)) : p.from;
  if (daysBetween(from, p.to) <= 45) {
    const out: Slot[] = [];
    for (let end = p.to; end >= from; end = addDays(end, -7)) {
      const start = addDays(end, -6);
      out.unshift({ name: day(start < from ? from : start).replace(/ \d{4}$/, ""), from: start < from ? from : start, to: end });
    }
    return out;
  }
  const earliest = `${Number(p.to.slice(0, 4)) - 2}${p.to.slice(4)}`;
  if (from < earliest) from = earliest;
  const out: Slot[] = [];
  for (let ym = from.slice(0, 7); ym <= p.to.slice(0, 7);) {
    const [y, m] = ym.split("-").map(Number),
      next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
    out.push({ name: monthName(ym), from: `${ym}-01`, to: addDays(`${next}-01`, -1) });
    ym = next;
  }
  return out;
}
export const perSlot = (s: Slot[], rows: { on: string; value?: number }[]) =>
  s.map((x) => rows.reduce((a, r) => (r.on >= x.from && r.on <= x.to ? a + (r.value ?? 1) : a), 0));
export const sum = <T>(list: T[], pick: (x: T) => number) => list.reduce((a, x) => a + pick(x), 0);

/* ---------- Counting ---------- */
export const campaignDay = (d: { startsOn: string | null; createdAt: Date }) => d.startsOn ?? dayOf(d.createdAt);
export const KIND_COLORS = { enquiry: "#D0CBDD", active: "#C6B2F3", done: "#7CCFB4", lost: "#F3A6B9" } as const;
export const KIND_NAMES = { enquiry: "Being planned", active: "Active", done: "Completed", lost: "Cancelled" } as const;
export type Kind = keyof typeof KIND_NAMES;
export const byKind = (deals: { stage: { kind: string } }[]) =>
  (["enquiry", "active", "done", "lost"] as Kind[]).map((k) => ({
    kind: k,
    name: KIND_NAMES[k],
    color: KIND_COLORS[k],
    value: deals.filter((d) => d.stage.kind === k).length,
  }));
export function countRequests(list: { state: string }[]) {
  const n = { total: list.length, pending: 0, approved: 0, rejected: 0 };
  for (const r of list) n[requestGroup(r.state)]++;
  return n;
}
export const GROUP_COLORS = { pending: "#F6B795", approved: "#7CCFB4", rejected: "#F3A6B9" };
/** Steps of a request with their names and colours from master data, in the order they happen. */
export const requestStates = (m: Masters) =>
  m.items
    .filter((i) => i.type === "request_status")
    .map((i) => ({ state: String(i.meta.kind), name: i.name, color: i.color ?? "#D0CBDD" }));
export const stateOf = (m: Masters, state: string) =>
  requestStates(m).find((s) => s.state === state) ?? { state, name: state, color: "#D0CBDD" };

export function moneyNow(deals: Deal[]) {
  const live = deals.filter((d) => d.live),
    people = live.flatMap((d) =>
      d.people
        .filter((p) => !["paid", "cancelled"].includes(p.state) && p.balance > 0)
        .map((p) => ({
          ...p,
          dealId: d.id,
          title: d.title,
          brand: d.brand.name,
          brandPaid: d.totals.toCollect <= 0,
          brandPart: d.totals.received > 0,
        })),
    );
  const owing = live.filter((d) => d.totals.toCollect > 0);
  return {
    worth: sum(live, (d) => d.totals.total),
    received: sum(live, (d) => d.totals.received),
    toCollect: sum(owing, (d) => d.totals.toCollect),
    overdueIn: sum(
      owing.filter((d) => d.brandState === "overdue"),
      (d) => d.totals.toCollect,
    ),
    share: sum(live, (d) => d.totals.influencerTotal),
    paidOut: sum(live, (d) => d.totals.paidOut),
    toPay: sum(people, (p) => p.balance),
    overdueOut: sum(
      people.filter((p) => p.state === "overdue"),
      (p) => p.balance,
    ),
    commission: sum(live, (d) => d.totals.commission),
    owing: owing.sort((a, b) => (a.paymentDueOn ?? "9999").localeCompare(b.paymentDueOn ?? "9999")),
    people: people.sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999")),
  };
}
export const allPayments = (deals: Deal[]) =>
  deals.flatMap((d) =>
    d.payments.map((p) => ({
      ...p,
      title: d.title,
      brandId: d.brandId,
      brand: d.brand.name,
      person: d.items.find((i) => i.influencerId === p.influencerId)?.name ?? "",
    })),
  );

/* ---------- Things that wait for the office ---------- */
export type Task = { text: string; more: string; href: string; late?: boolean };
export async function officeTasks(me: Me, s: AppSettings, deals: Deal[]): Promise<Task[]> {
  const now = today(),
    out: Task[] = [],
    money = can(me, "money.view") && s.modules.deals,
    seeDeals = can(me, "deals.view") && s.modules.deals;
  if (s.modules.requests && can(me, "requests.manage")) {
    const open = await db
      .select({
        r: { id: t.requests.id, state: t.requests.state, reply: t.requests.reply, company: t.requests.company },
        person: t.influencers.name,
      })
      .from(t.requests)
      .leftJoin(t.influencers, eq(t.influencers.id, t.requests.influencerId))
      .where(inArray(t.requests.state, ["new", "accepted", "declined"]))
      .orderBy(asc(t.requests.id));
    for (const { r, person } of open)
      out.push({
        text:
          r.state === "new"
            ? r.reply
              ? `${r.company} answered your question`
              : `Decide on ${r.company}'s request${person ? ` for ${person}` : ""}`
            : r.state === "accepted"
              ? `${person} said yes to ${r.company}. Start the campaign`
              : `${person} said no to ${r.company}. Suggest someone else`,
        more: requestNo(r.id),
        href: `/admin/requests/${r.id}`,
      });
    const unread = await db
      .selectDistinctOn([t.messages.brandId, t.messages.influencerId], { m: t.messages, brand: t.brands.name, person: t.influencers.name })
      .from(t.messages)
      .leftJoin(t.brands, eq(t.brands.id, t.messages.brandId))
      .leftJoin(t.influencers, eq(t.influencers.id, t.messages.influencerId))
      .where(and(eq(t.messages.fromOffice, false), isNull(t.messages.readAt)))
      .orderBy(t.messages.brandId, t.messages.influencerId, desc(t.messages.id));
    for (const x of unread)
      out.push({
        text: `New message from ${x.brand ?? x.person}`,
        more: x.m.body.slice(0, 80),
        href: `/admin/messages?${x.m.brandId ? `brand=${x.m.brandId}` : `influencer=${x.m.influencerId}`}`,
      });
  }
  if (can(me, "influencers.view"))
    for (const p of await db
      .select({ id: t.influencers.id, name: t.influencers.name })
      .from(t.influencers)
      .where(and(eq(t.influencers.status, "pending"), isNull(t.influencers.deletedAt))))
      out.push({ text: `${p.name} wants to join`, more: "Influencer to approve", href: `/admin/influencers/${p.id}` });
  if (can(me, "brands.view")) {
    for (const b of await db
      .select({ id: t.brands.id, name: t.brands.name })
      .from(t.brands)
      .where(and(eq(t.brands.status, "pending"), isNull(t.brands.deletedAt))))
      out.push({ text: `${b.name} wants to join`, more: "Brand to approve", href: `/admin/brands/${b.id}` });
    for (const b of await db
      .select({ id: t.brands.id, name: t.brands.name, nextFollowUp: t.brands.nextFollowUp })
      .from(t.brands)
      .where(and(lte(t.brands.nextFollowUp, now), isNull(t.brands.deletedAt))))
      out.push({ text: `Follow up with ${b.name}`, more: `Planned for ${day(b.nextFollowUp)}`, href: `/admin/brands/${b.id}` });
  }
  if (can(me, "users.manage"))
    for (const u of await db.select().from(t.user).where(isNotNull(t.user.resetAskedAt)))
      out.push({
        text: `${u.name} forgot their password`,
        more: "Check that it is really them, then send a new one",
        href: `/admin/users?q=${encodeURIComponent(u.email)}`,
      });
  if (seeDeals)
    for (const d of deals.filter((x) => x.live))
      for (const i of d.items.filter((x) => x.answer === "accepted")) {
        const href = `/admin/deals/${d.id}`;
        if (i.postStatus === "submitted") out.push({ text: `Check ${i.name}'s post`, more: d.title, href });
        else if (i.postStatus === "brand_ok")
          out.push({ text: `${d.brand.name} is happy with ${i.name}'s post. Approve it`, more: d.title, href });
        else if (i.postStatus === "brand_changes")
          out.push({ text: `${d.brand.name} wants changes on ${i.name}'s post`, more: d.title, href });
        else if (!["approved", "shared"].includes(i.postStatus) && i.dueOn && i.dueOn < now)
          out.push({ text: `${i.name}'s post is late`, more: `${d.title}, due ${day(i.dueOn)}`, href, late: true });
      }
  if (money) {
    const n = moneyNow(deals);
    for (const d of n.owing.filter((x) => x.brandState === "overdue"))
      out.push({
        text: `${d.brand.name} owes ${rupees(d.totals.toCollect)}`,
        more: `${d.title}, ${plural(daysBetween(d.paymentDueOn!, now), "day")} late`,
        href: `/admin/deals/${d.id}`,
        late: true,
      });
    for (const p of n.people.filter((x) => x.state === "overdue"))
      out.push({
        text: `${p.name} is still waiting for ${rupees(p.balance)}`,
        more: `${p.title}, ${plural(daysBetween(p.dueOn!, now), "day")} late`,
        href: `/admin/deals/${p.dealId}#payments`,
        late: true,
      });
  }
  if (can(me, "influencers.edit"))
    for (const w of await db
      .select({ w: { title: t.works.title, influencerId: t.works.influencerId }, name: t.influencers.name })
      .from(t.works)
      .innerJoin(t.influencers, eq(t.influencers.id, t.works.influencerId))
      .where(eq(t.works.approved, false)))
      out.push({ text: `Check new work from ${w.name}`, more: w.w.title, href: `/admin/influencers/${w.w.influencerId}?tab=work` });
  return out.sort((a, b) => Number(!!b.late) - Number(!!a.late));
}
/** Only the step of each request: that is all the charts need. */
export const requestsIn = (p: Period) =>
  db
    .select({ state: t.requests.state })
    .from(t.requests)
    .where(
      p.all
        ? undefined
        : and(
            gte(t.requests.createdAt, new Date(`${p.from}T00:00:00+05:30`)),
            lte(t.requests.createdAt, new Date(`${p.to}T23:59:59+05:30`)),
          ),
    );
