import { and, asc, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";
import { db, ensureReady, schema as t } from "@/db";
import { cached } from "./cache";
import { dealTotals, isLive } from "./money";
import { addDays, today } from "./format";
import { brandPayState, payoutState } from "./flow";
import { getSettings } from "./settings";
import { getMasters, type Masters } from "./masters";

/* ---------- Campaigns with every total worked out ---------- */
const byDeal = <T extends { dealId: number }>(list: T[]) => {
  const out = new Map<number, T[]>();
  for (const x of list) (out.get(x.dealId) ?? out.set(x.dealId, []).get(x.dealId)!).push(x);
  return (id: number) => out.get(id) ?? [];
};
export async function loadDeals(
  where?: SQL,
  opts: { deleted?: boolean; inside?: { tx: Pick<typeof db, "select">; masters: Masters } } = {},
) {
  await ensureReady();
  /* Inside a transaction every read must go through that transaction. Reading through "db" there would wait forever
     on the built-in database, which has a single connection. So the master data is loaded before and handed in. */
  const m = opts.inside?.masters ?? (await getMasters());
  const c = opts.inside?.tx ?? db;
  const wait = opts.inside ? 0 : (await getSettings()).money.payoutDays;
  const rows = await c
    .select({ deal: t.deals, brand: t.brands })
    .from(t.deals)
    .innerJoin(t.brands, eq(t.brands.id, t.deals.brandId))
    .where(and(opts.deleted ? undefined : isNull(t.deals.deletedAt), where))
    .orderBy(desc(t.deals.id));
  const ids = rows.map((r) => r.deal.id);
  if (!ids.length) return [];
  const itemRows = await c
    .select({
      item: t.dealItems,
      name: t.influencers.name,
      slug: t.influencers.slug,
      photo: t.influencers.photo,
      phone: t.influencers.phone,
      whatsapp: t.influencers.whatsapp,
    })
    .from(t.dealItems)
    .innerJoin(t.influencers, eq(t.influencers.id, t.dealItems.influencerId))
    .where(inArray(t.dealItems.dealId, ids))
    .orderBy(asc(t.dealItems.id));
  const items = byDeal(itemRows.map(({ item, ...p }) => ({ ...item, ...p, workType: m.name(item.workTypeId) })));
  const pays = byDeal(
    await c.select().from(t.payments).where(inArray(t.payments.dealId, ids)).orderBy(desc(t.payments.paidOn), desc(t.payments.id)),
  );
  const steps = byDeal(await c.select().from(t.payouts).where(inArray(t.payouts.dealId, ids)));
  const now = today();
  return rows.map(({ deal, brand }) => {
    const mine = items(deal.id),
      records = pays(deal.id),
      payments = records.filter((p) => !p.removedAt);
    const stage = m.get(deal.stageId),
      kind = m.kind(deal.stageId),
      live = isLive(kind),
      cancelled = kind === "lost";
    const totals = dealTotals(mine, payments);
    /* what each influencer gets, by when, and where that money stands */
    const people = totals.byInfluencer.map((p) => {
      const row = steps(deal.id).find((x) => x.influencerId === p.influencerId),
        who = mine.find((i) => i.influencerId === p.influencerId);
      const dueOn = row?.dueOn ?? (deal.paymentDueOn ? addDays(deal.paymentDueOn, wait) : null),
        step = row?.step ?? "not_initiated";
      return {
        ...p,
        name: who?.name ?? "Influencer",
        photo: who?.photo ?? null,
        phone: who?.whatsapp || who?.phone || "",
        step,
        dueOn,
        state:
          live || cancelled ? payoutState({ step, due: p.due, paid: p.paid, dueOn, today: now, cancelled }) : ("not_initiated" as const),
      };
    });
    const brandState = brandPayState({
      price: totals.total,
      received: totals.received,
      dueOn: deal.paymentDueOn,
      today: now,
      live,
      cancelled,
    });
    return {
      ...deal,
      brand,
      items: mine,
      payments,
      records,
      people,
      hasMoney: totals.received !== 0 || totals.paidOut !== 0,
      totals,
      live,
      cancelled,
      brandState,
      stage: { id: deal.stageId, name: stage?.name ?? "Unknown", color: stage?.color ?? "#D0CBDD", kind },
      collectLate: brandState === "overdue",
    };
  });
}
export type Deal = Awaited<ReturnType<typeof loadDeals>>[number];
/** Every campaign, for the screens that add them all up. What is late depends on the day, so each day has its own answer. */
export const allDeals = () => cached(`deals:${today()}`, () => loadDeals());
