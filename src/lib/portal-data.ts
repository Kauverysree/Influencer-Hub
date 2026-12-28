import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { getMasters } from "./masters";
import { loadDeals, type Deal } from "./campaigns";
import { cached } from "./cache";
import { requestNo, SEEN_BY_INFLUENCER } from "./flow";
import { today } from "./format";
import { billable } from "./money";

/*
  The only doors through which influencers and brands get data about their work.
  Each one builds a new, smaller object, so hidden details are never even sent to their screen:
  - an influencer never gets the brand's price, the commission, other influencers, office remarks or any brand contact
  - a brand never gets the commission, the influencer's share, office remarks or any influencer contact
*/

/* ---------- For an influencer ---------- */
const checking = ["submitted", "shared", "brand_ok", "brand_changes"];
const forInfluencer = (d: Deal, id: number) => {
  const money = d.people.find((p) => p.influencerId === id);
  return {
    dealId: d.id,
    title: d.title,
    brand: d.brand.name,
    brief: d.brief,
    startsOn: d.startsOn,
    dueOn: d.dueOn,
    stage: d.stage,
    live: d.live,
    cancelled: d.cancelled,
    items: d.items
      .filter((i) => i.influencerId === id && i.answer !== "draft")
      .map((i) => ({
        id: i.id,
        work: i.workType,
        quantity: i.quantity,
        details: i.details,
        amount: i.influencerAmount,
        dueOn: i.dueOn,
        answer: i.answer,
        postUrl: i.postUrl,
        /* the talk between the office and the brand about a post stays there */
        postStatus: checking.includes(i.postStatus) ? "submitted" : i.postStatus,
        feedback: i.postStatus === "changes" ? i.feedback : "",
        fromRequest: i.requestId,
      })),
    pay: {
      agreed: money?.due ?? 0,
      paid: money?.paid ?? 0,
      left: Math.max(money?.balance ?? 0, 0),
      dueOn: money?.dueOn ?? null,
      state: money?.state ?? "not_initiated",
    },
  };
};
export type CreatorDeal = ReturnType<typeof forInfluencer>;
/* Kept until the next save anywhere in the app. The number of the person or brand is part of the name, so nobody can get what belongs to someone else. */
export const dealsForInfluencer = (id: number) => cached(`person-deals:${id}:${today()}`, () => readDealsForInfluencer(id));
async function readDealsForInfluencer(influencerId: number): Promise<CreatorDeal[]> {
  const ids = (
    await db
      .selectDistinct({ id: t.dealItems.dealId })
      .from(t.dealItems)
      .where(and(eq(t.dealItems.influencerId, influencerId), ne(t.dealItems.answer, "draft")))
  ).map((x) => x.id);
  return ids.length ? (await loadDeals(inArray(t.deals.id, ids))).map((d) => forInfluencer(d, influencerId)) : [];
}
export const paymentsForInfluencer = (id: number) => cached(`person-payments:${id}`, () => readPaymentsForInfluencer(id));
async function readPaymentsForInfluencer(influencerId: number) {
  const m = await getMasters();
  const rows = await db
    .select({ p: t.payments, title: t.deals.title })
    .from(t.payments)
    .innerJoin(t.deals, eq(t.deals.id, t.payments.dealId))
    .where(
      and(
        eq(t.payments.influencerId, influencerId),
        eq(t.payments.direction, "out"),
        isNull(t.payments.removedAt),
        isNull(t.deals.deletedAt),
      ),
    )
    .orderBy(desc(t.payments.paidOn), desc(t.payments.id));
  return rows.map(({ p, title }) => ({
    id: p.id,
    dealId: p.dealId,
    title,
    amount: p.amount,
    paidOn: p.paidOn,
    method: m.name(p.methodId),
    reference: p.reference,
    verified: !!p.verifiedAt,
  }));
}
/** Requests the office has approved for this influencer. The brand's own words and price stay out. */
export const requestsForInfluencer = (id: number) => cached(`person-requests:${id}`, () => readRequestsForInfluencer(id));
async function readRequestsForInfluencer(influencerId: number) {
  const m = await getMasters();
  const rows = await db
    .select()
    .from(t.requests)
    .where(and(eq(t.requests.influencerId, influencerId), inArray(t.requests.state, SEEN_BY_INFLUENCER)))
    .orderBy(desc(t.requests.id));
  return rows.map((r) => ({
    id: r.id,
    no: requestNo(r.id),
    title: r.title || `${r.company} collaboration`,
    brand: r.company,
    brief: r.brief,
    work: m.name(r.workTypeId),
    quantity: r.quantity,
    neededBy: r.neededBy,
    amount: r.offerAmount ?? 0,
    state: r.state,
    at: r.reviewedAt ?? r.createdAt,
    answerNote: r.answerNote,
    answeredAt: r.answeredAt,
    dealId: r.dealId,
  }));
}
export type CreatorRequest = Awaited<ReturnType<typeof requestsForInfluencer>>[number];

/* ---------- For a brand ---------- */
export const dealsForBrand = (id: number, dealId = 0) =>
  cached(`brand-deals:${id}:${dealId}:${today()}`, () => readDealsForBrand(id, dealId));
async function readDealsForBrand(brandId: number, dealId: number) {
  const rows = await loadDeals(and(eq(t.deals.brandId, brandId), dealId ? eq(t.deals.id, dealId) : undefined)),
    m = await getMasters();
  const ids = [...new Set(rows.flatMap((d) => d.items.map((i) => i.influencerId)))];
  const open = new Set(
    ids.length
      ? (
          await db
            .select({ id: t.influencers.id })
            .from(t.influencers)
            .where(and(inArray(t.influencers.id, ids), eq(t.influencers.visible, true), eq(t.influencers.status, "active")))
        ).map((x) => x.id)
      : [],
  );
  return rows.map((d) => ({
    id: d.id,
    title: d.title,
    brief: d.brief,
    startsOn: d.startsOn,
    dueOn: d.dueOn,
    payBy: d.paymentDueOn,
    stage: d.stage,
    live: d.live,
    cancelled: d.cancelled,
    createdAt: d.createdAt,
    total: d.totals.total,
    paid: d.totals.received,
    left: d.live ? Math.max(d.totals.toCollect, 0) : 0,
    payState: d.brandState,
    items: billable(d.items).map((i) => {
      const seen = ["shared", "brand_ok", "brand_changes", "approved"].includes(i.postStatus);
      return {
        id: i.id,
        name: i.name,
        photo: i.photo,
        slug: open.has(i.influencerId) ? i.slug : null,
        work: i.workType,
        quantity: i.quantity,
        details: i.details,
        price: i.brandAmount,
        dueOn: i.dueOn,
        confirmed: i.answer === "accepted",
        post: seen ? i.postStatus : i.postStatus === "changes" ? "changes" : i.postUrl ? "office" : "waiting",
        postUrl: seen ? i.postUrl : "",
        myFeedback: seen ? i.brandFeedback : "",
      };
    }),
    payments: d.payments
      .filter((p) => p.direction !== "out")
      .map((p) => ({
        id: p.id,
        back: p.direction === "back",
        amount: p.amount,
        paidOn: p.paidOn,
        method: m.name(p.methodId),
        reference: p.reference,
        verified: !!p.verifiedAt,
      })),
  }));
}
export type BrandDeal = Awaited<ReturnType<typeof dealsForBrand>>[number];
/** A brand's own requests. What was offered to the influencer and what they answered in words stays with the office. */
export const requestsForBrand = (id: number) => cached(`brand-requests:${id}`, () => readRequestsForBrand(id));
async function readRequestsForBrand(brandId: number) {
  const m = await getMasters();
  const rows = await db
    .select({ r: t.requests, person: t.influencers.name, photo: t.influencers.photo })
    .from(t.requests)
    .leftJoin(t.influencers, eq(t.influencers.id, t.requests.influencerId))
    .where(eq(t.requests.brandId, brandId))
    .orderBy(desc(t.requests.id));
  return rows.map(({ r, person, photo }) => ({
    id: r.id,
    no: requestNo(r.id),
    title: r.title,
    person,
    photo,
    work: m.name(r.workTypeId),
    quantity: r.quantity,
    message: r.message,
    budget: r.budget,
    neededBy: r.neededBy,
    state: r.state,
    createdAt: r.createdAt,
    question: r.question,
    reply: r.reply,
    reason: r.state === "rejected" ? r.reason : "",
    price: r.brandPrice,
    dealId: r.dealId,
  }));
}
export type BrandRequest = Awaited<ReturnType<typeof requestsForBrand>>[number];
