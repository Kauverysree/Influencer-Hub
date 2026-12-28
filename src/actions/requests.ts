"use server";
import crypto from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, ensureReady, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { entryId, isBrand, isInfluencer } from "@/lib/guards";
import { getMasters } from "@/lib/masters";
import { isPublic } from "@/lib/public-people";
import { noContact } from "@/lib/forms";
import { parseFields, UserError, type Field, type Values } from "@/lib/fields";
import { REQUEST_FLOW, requestNo, type RequestStep } from "@/lib/flow";
import { addDays, rupees, today } from "@/lib/format";
import { splitLine } from "@/lib/money";
import { notifyBrand, notifyInfluencers, notifyStaff } from "@/lib/notify";
import { freeSlug, slowDown, type Tx } from "@/lib/server-helpers";
import { getSettings } from "@/lib/settings";
import { can, type Me } from "@/lib/session";

/** Brands and influencers can use this only while the office has requests switched on. */
const open = async () => {
  if (!(await getSettings()).modules.requests) throw new UserError("Requests are switched off right now. Please call us.");
};
type Row = typeof t.requests.$inferSelect;

/**
 * Moves a request one step. The rules live in lib/flow.ts. The state is checked again inside the save,
 * so two people pressing different buttons at the same moment cannot both succeed.
 */
async function step(what: RequestStep, id: number, mine: ReturnType<typeof eq> | undefined, set: Partial<Row>, tx: Tx = db): Promise<Row> {
  const rule = REQUEST_FLOW[what];
  const [r] = await tx
    .update(t.requests)
    .set({ ...set, state: rule.to })
    .where(and(eq(t.requests.id, entryId(id)), mine, inArray(t.requests.state, rule.from)))
    .returning();
  if (r) return r;
  const [now] = await tx
    .select({ state: t.requests.state })
    .from(t.requests)
    .where(and(eq(t.requests.id, entryId(id)), mine));
  throw new UserError(
    now ? "This request has already moved on. Reload the page to see where it stands." : "This request no longer exists.",
  );
}
const who = async (id: number | null) =>
  (id ? (await db.select({ name: t.influencers.name }).from(t.influencers).where(eq(t.influencers.id, id)))[0]?.name : undefined) ??
  "an influencer";

/* ---------- Asking for influencers ---------- */
/** Only influencers this visitor could really see may be asked for. */
async function visibleIds(ids: unknown, token?: unknown) {
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 30);
  if (!clean.length) return [];
  const shown = await db
    .select({ id: t.influencers.id })
    .from(t.influencers)
    .where(and(isPublic, inArray(t.influencers.id, clean)));
  const ok = new Set(shown.map((x) => x.id));
  if (token) {
    const [s] = await db
      .select()
      .from(t.shortlists)
      .where(and(eq(t.shortlists.token, String(token)), eq(t.shortlists.active, true)));
    s?.influencerIds.forEach((i) => ok.add(i));
  }
  return clean.filter((i) => ok.has(i));
}
const askFields = async (): Promise<Field[]> => [
  { name: "title", label: "Campaign name", type: "text", max: 120 },
  { name: "workTypeId", label: "Type of work", type: "select", options: (await getMasters()).options("work_type") },
  { name: "quantity", label: "How many", type: "number", min: 1, max: 100 },
  { name: "message", label: "What do you want to promote?", type: "textarea", required: true, max: 2000 },
  { name: "budget", label: "Your budget", type: "money" },
  { name: "neededBy", label: "Needed by", type: "date" },
];
/** One request for each person, so each can be approved, answered and paid on its own. */
async function save(ids: number[], v: Values, base: Partial<typeof t.requests.$inferInsert>) {
  const { quantity, ...rest } = v,
    groupKey = crypto.randomUUID();
  const rows = (ids.length ? ids : [null]).map(
    (influencerId) => ({ ...rest, ...base, quantity: quantity ?? 1, influencerId, groupKey }) as typeof t.requests.$inferInsert,
  );
  return db.insert(t.requests).values(rows).returning();
}
export async function sendRequest(raw: Values) {
  return run(null, async (me) => {
    await ensureReady();
    const s = await getSettings();
    if (!s.modules.requests || !s.modules.website) throw new UserError("Requests are switched off right now. Please call us.");
    if (raw.companyWebsite) return { message: "Request sent" }; // a hidden box only robots fill in
    const v = parseFields(
      [
        { name: "company", label: "Business name", type: "text", required: true, max: 80 },
        { name: "name", label: "Your name", type: "text", required: true, max: 80 },
        { name: "phone", label: "Phone", type: "tel", required: true },
        { name: "email", label: "Email", type: "email" },
        ...(await askFields()),
      ],
      raw,
    );
    await slowDown("request");
    const rows = await save(await visibleIds(raw.influencerIds, raw.token), v, { source: raw.token ? "shortlist" : "website" });
    await notifyStaff("requests.manage", `New request from ${v.company}`, `/admin/requests/${rows[0].id}`);
    for (const r of rows) await log(me, `${requestNo(r.id)} received from ${v.company}`, "request", r.id);
    return { message: "Request sent" };
  });
}
export async function brandRequest(raw: Values) {
  return run(isBrand, async (me) => {
    const s = await getSettings();
    if (!s.brandLogin.canRequest || !s.modules.requests) throw new UserError("Please call us to make a request.");
    const v = parseFields(await askFields(), raw);
    const [b] = await db.select().from(t.brands).where(eq(t.brands.id, me.brandId!));
    const rows = await save(await visibleIds(raw.influencerIds), v, {
      brandId: b.id,
      company: b.name,
      name: me.name,
      phone: b.phone,
      email: me.email,
      source: "brand login",
    });
    await notifyStaff("requests.manage", `New request from ${b.name}`, `/admin/requests/${rows[0].id}`);
    for (const r of rows) await log(me, `${requestNo(r.id)} sent by ${b.name}`, "request", r.id);
    return { message: rows.length > 1 ? `${rows.length} requests sent` : "Request sent", go: "/partner/requests" };
  });
}

/* ---------- The brand ---------- */
export async function replyToOffice(id: number, raw: Values) {
  return run(isBrand, async (me) => {
    await open();
    const v = parseFields([{ name: "reply", label: "Your answer", type: "textarea", required: true, max: 2000 }], raw);
    const r = await step("reply", id, eq(t.requests.brandId, me.brandId!), { reply: v.reply });
    await notifyStaff("requests.manage", `${r.company} answered your question on ${requestNo(r.id)}`, `/admin/requests/${r.id}`);
    await log(me, `${r.company} answered the question`, "request", r.id);
    return { message: "Answer sent" };
  });
}
export async function withdrawRequest(id: number) {
  return run(isBrand, async (me) => {
    await open();
    const r = await step("withdraw", id, eq(t.requests.brandId, me.brandId!), {});
    await notifyStaff("requests.manage", `${r.company} took back ${requestNo(r.id)}`, `/admin/requests/${r.id}`);
    await log(me, `${r.company} took the request back`, "request", r.id);
    return { message: "Request taken back" };
  });
}

/* ---------- The influencer ---------- */
export async function answerRequest(id: number, yes: boolean, note = "") {
  return run(isInfluencer, async (me) => {
    await open();
    if (!(await getSettings()).influencerLogin.canAnswer) throw new UserError("Please call us to answer this request.");
    const r = await step(yes === true ? "accept" : "decline", id, eq(t.requests.influencerId, me.influencerId!), {
      answerNote: String(note).trim().slice(0, 500),
      answeredAt: new Date(),
    });
    await notifyStaff("requests.manage", `${me.name} ${yes ? "accepted" : "declined"} ${requestNo(r.id)}`, `/admin/requests/${r.id}`);
    if (r.brandId)
      await notifyBrand(
        r.brandId,
        yes
          ? `Good news on ${requestNo(r.id)}: the influencer said yes. We are planning the campaign.`
          : `The influencer cannot take ${requestNo(r.id)}. We will suggest someone else.`,
        `/partner/requests/${r.id}`,
      );
    await log(me, `${me.name} ${yes ? "accepted" : "declined"} the request`, "request", r.id);
    return { message: yes ? "Accepted. The office plans the next steps with you." : "Declined. Thank you for telling us." };
  });
}

/* ---------- The office ---------- */
export async function askBrand(id: number, raw: Values) {
  return run("requests.manage", async (me) => {
    const v = parseFields([{ name: "question", label: "Your question", type: "textarea", required: true, max: 1000 }], raw);
    const r = await step("ask", id, undefined, { question: v.question, reply: "" });
    if (r.brandId) await notifyBrand(r.brandId, `We have a question about ${requestNo(r.id)}`, `/partner/requests/${r.id}`);
    await log(me, `Asked the brand: ${v.question}`.slice(0, 300), "request", r.id);
    return { message: r.brandId ? "Question sent to the brand" : "Question saved. This sender has no login, so call or write to them." };
  });
}
export async function rejectRequest(id: number, raw: Values) {
  return run("requests.manage", async (me) => {
    const v = parseFields([{ name: "reason", label: "Reason", type: "textarea", required: true, max: 500 }], raw);
    noContact("Reason", v.reason);
    const before = (
      await db
        .select({ state: t.requests.state, influencerId: t.requests.influencerId })
        .from(t.requests)
        .where(eq(t.requests.id, entryId(id)))
    )[0];
    const r = await step("reject", id, undefined, { reason: v.reason, reviewedAt: new Date(), reviewedBy: me.name });
    if (r.brandId) await notifyBrand(r.brandId, `${requestNo(r.id)} was not approved`, `/partner/requests/${r.id}`);
    if (before && ["approved", "accepted"].includes(before.state) && r.influencerId)
      await notifyInfluencers([r.influencerId], `${r.title || r.company} will not go ahead`, "/creator/requests");
    await log(me, `Rejected: ${v.reason}`, "request", r.id);
    return { message: "Request rejected" };
  });
}
export async function reopenRequest(id: number) {
  return run("requests.manage", async (me) => {
    const r = await step("reopen", id, undefined, { reason: "", answerNote: "", answeredAt: null, reviewedAt: null, reviewedBy: "" });
    if (r.brandId) await notifyBrand(r.brandId, `${requestNo(r.id)} is open again`, `/partner/requests/${r.id}`);
    await log(me, "Opened the request again", "request", r.id);
    return { message: "Request is open again" };
  });
}
/** Approve and send to the influencer, or change what was sent while they have not answered yet. */
export async function approveRequest(id: number, raw: Values) {
  return run("requests.manage", async (me) => {
    const m = await getMasters(),
      money = can(me, "money.view");
    const [old] = await db
      .select()
      .from(t.requests)
      .where(eq(t.requests.id, entryId(id)));
    if (!old) throw new UserError("This request no longer exists.");
    if (!old.brandId) throw new UserError("Save the sender as a brand first. Then the campaign and the payments have somewhere to go.");
    const people = await db
      .select({ id: t.influencers.id, name: t.influencers.name })
      .from(t.influencers)
      .where(and(isNull(t.influencers.deletedAt), eq(t.influencers.status, "active")));
    const v = parseFields(
      [
        {
          name: "influencerId",
          label: "Influencer",
          type: "select",
          required: true,
          options: people.map((p) => ({ value: p.id, label: p.name })),
        },
        { name: "title", label: "Campaign name", type: "text", required: true, max: 120 },
        { name: "workTypeId", label: "Type of work", type: "select", required: true, options: m.options("work_type", [old.workTypeId]) },
        { name: "quantity", label: "How many", type: "number", required: true, min: 1, max: 100 },
        { name: "neededBy", label: "Post by", type: "date" },
        { name: "brief", label: "What the influencer reads", type: "textarea", required: true, max: 3000 },
        ...(money
          ? ([
              { name: "brandPrice", label: "Brand pays", type: "money", required: true },
              { name: "offerAmount", label: "Influencer gets", type: "money", required: true },
            ] as Field[])
          : []),
      ],
      raw,
    );
    noContact("What the influencer reads", v.brief, v.title);
    if (money && v.offerAmount > v.brandPrice) throw new UserError("The influencer would get more than the brand pays.");
    if (!money && old.offerAmount === null)
      throw new UserError("Someone who can see prices has to approve this first time, because it needs an amount.");
    const again = old.state === "approved",
      swapped = again && old.influencerId !== v.influencerId;
    const r = await step("approve", id, undefined, {
      ...v,
      reviewedAt: again ? old.reviewedAt : new Date(),
      reviewedBy: me.name,
      question: "",
      reason: "",
    });
    if (swapped && old.influencerId) await notifyInfluencers([old.influencerId], `${r.title} will not go ahead`, "/creator/requests");
    await notifyInfluencers(
      [r.influencerId!],
      again && !swapped ? `Details changed: ${r.title}` : `New collaboration request: ${r.title}`,
      "/creator/requests",
    );
    if (!again) await notifyBrand(r.brandId!, `${requestNo(r.id)} is approved. We have asked the influencer.`, `/partner/requests/${r.id}`);
    const name = people.find((p) => p.id === r.influencerId)?.name;
    await log(
      me,
      `${again ? "Changed and sent again to" : "Approved and sent to"} ${name}${money ? ` for ${rupees(r.offerAmount!)}` : ""}`,
      "request",
      r.id,
    );
    return { message: `Sent to ${name}` };
  });
}
/** Records an answer given on the phone. */
export async function answerFor(id: number, yes: boolean) {
  return run("requests.manage", async (me) => {
    const r = await step(yes === true ? "accept" : "decline", id, undefined, {
      answeredAt: new Date(),
      answerNote: `Answered by phone, recorded by ${me.name}`,
    });
    if (r.brandId)
      await notifyBrand(
        r.brandId,
        `${requestNo(r.id)}: the influencer ${yes ? "said yes" : "cannot take this one"}`,
        `/partner/requests/${r.id}`,
      );
    await log(me, `Recorded that ${await who(r.influencerId)} ${yes ? "accepted" : "declined"}`, "request", r.id);
    return { message: "Answer recorded" };
  });
}
/** Turns an accepted request into a campaign, or adds it to one the brand already has. */
export async function requestToCampaign(id: number, dealId: number | null) {
  return run(
    (me) => can(me, "requests.manage") && can(me, "deals.edit"),
    async (me) => {
      const m = await getMasters(),
        s = await getSettings();
      const stage = m.list("deal_stage").find((x) => x.meta.kind === "active");
      if (!stage) throw new UserError("Add a campaign stage for confirmed work in master data first.");
      const out = await db.transaction(async (tx) => {
        const r = await step("campaign", id, undefined, {}, tx);
        if (!r.brandId || !r.influencerId || !r.workTypeId)
          throw new UserError("This request is missing the brand, the influencer or the type of work.");
        let to = dealId ? entryId(dealId) : 0;
        if (to) {
          const [d] = await tx
            .select()
            .from(t.deals)
            .where(and(eq(t.deals.id, to), eq(t.deals.brandId, r.brandId), isNull(t.deals.deletedAt)));
          if (!d) throw new UserError("That campaign belongs to another brand or was deleted.");
        } else {
          const day = today(),
            end = r.neededBy && r.neededBy > day ? r.neededBy : day;
          const [d] = await tx
            .insert(t.deals)
            .values({
              title: r.title,
              brandId: r.brandId,
              stageId: stage.id,
              brief: r.brief,
              startsOn: day,
              dueOn: r.neededBy,
              paymentDueOn: addDays(end, s.money.paymentDays),
            })
            .returning();
          to = d.id;
        }
        const price = r.brandPrice ?? 0,
          offer = r.offerAmount ?? 0;
        await tx.insert(t.dealItems).values({
          dealId: to,
          influencerId: r.influencerId,
          workTypeId: r.workTypeId,
          quantity: r.quantity,
          dueOn: r.neededBy,
          brandAmount: price,
          commissionType: "fixed",
          commissionValue: price - offer,
          ...splitLine(price, "fixed", price - offer),
          answer: "accepted",
          answerNote: r.answerNote,
          requestId: r.id,
        });
        await tx.update(t.requests).set({ dealId: to }).where(eq(t.requests.id, r.id));
        return { r, to };
      });
      await notifyBrand(out.r.brandId!, `${requestNo(out.r.id)} is now a campaign: ${out.r.title}`, `/partner/deals/${out.to}`);
      await notifyInfluencers([out.r.influencerId!], `Your campaign is confirmed: ${out.r.title}`, "/creator/deals");
      await log(me, `Made ${requestNo(out.r.id)} a campaign`, "request", out.r.id);
      await log(me, `${await who(out.r.influencerId)} joined from ${requestNo(out.r.id)}`, "deal", out.to);
      return { message: "Campaign ready", go: `/admin/deals/${out.to}` };
    },
  );
}
export async function saveRemark(id: number, raw: Values) {
  return run("requests.manage", async (me) => {
    const v = parseFields([{ name: "notes", label: "Office remarks", type: "textarea", max: 3000 }], raw);
    const [r] = await db
      .update(t.requests)
      .set({ notes: v.notes })
      .where(eq(t.requests.id, entryId(id)))
      .returning();
    if (!r) throw new UserError("This request no longer exists.");
    await log(me, "Changed the office remarks", "request", r.id);
    return { message: "Remarks saved" };
  });
}
export async function removeRequest(id: number) {
  return run("requests.manage", async (me) => {
    const [r] = await db
      .delete(t.requests)
      .where(and(eq(t.requests.id, entryId(id)), inArray(t.requests.state, ["new", "rejected", "withdrawn", "declined"])))
      .returning();
    if (!r) throw new UserError("Only a request that is new, rejected, declined or taken back can be deleted.");
    await log(me, `Deleted ${requestNo(r.id)} from ${r.company}`, "request", r.id);
    return { message: "Request deleted", go: "/admin/requests" };
  });
}
/** Saves the sender of a website request as a brand, so it can go ahead. */
export async function requestToBrand(id: number) {
  return run(
    (me: Me) => can(me, "requests.manage") && can(me, "brands.edit"),
    async (me) => {
      const [r] = await db
        .select()
        .from(t.requests)
        .where(eq(t.requests.id, entryId(id)));
      if (!r) throw new UserError("This request no longer exists.");
      if (r.brandId) return { message: "This sender is already a brand" };
      const name = await db.transaction(async (tx) => {
        const [same] = await tx
          .select()
          .from(t.brands)
          .where(and(isNull(t.brands.deletedAt), sql`lower(${t.brands.name}) = ${r.company.toLowerCase()}`));
        const b =
          same ??
          (
            await tx
              .insert(t.brands)
              .values({
                name: r.company,
                slug: await freeSlug(t.brands, r.company, undefined, tx),
                contactName: r.name,
                phone: r.phone,
                email: r.email,
              })
              .returning()
          )[0];
        await tx
          .update(t.requests)
          .set({ brandId: b.id })
          .where(r.groupKey ? eq(t.requests.groupKey, r.groupKey) : eq(t.requests.id, r.id));
        return b;
      });
      await log(me, `Saved ${r.company} as a brand`, "brand", name.id);
      return { message: `${r.company} is saved as a brand` };
    },
  );
}
