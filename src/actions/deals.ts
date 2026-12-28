"use server";
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { PAYOUT_STEPS } from "@/db/schema";
import { log, run } from "@/lib/action";
import { entryId, stillThere } from "@/lib/guards";
import { PAY_STATE, POST_STATUS } from "@/lib/config";
import { paymentNo } from "@/lib/flow";
import { dealFields, dealItemFields, noContact, paymentFields } from "@/lib/forms";
import { getMasters, splitCustom, type Masters } from "@/lib/masters";
import { loadDeals } from "@/lib/campaigns";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { addDays, day, rupees, today } from "@/lib/format";
import { splitLine } from "@/lib/money";
import { notifyBrand, notifyInfluencers } from "@/lib/notify";
import { holdDeal, onlyRealInfluencers } from "@/lib/server-helpers";
import { getSettings } from "@/lib/settings";
import { can } from "@/lib/session";

async function one(id: number, inside?: NonNullable<Parameters<typeof loadDeals>[1]>["inside"]) {
  const [d] = await loadDeals(eq(t.deals.id, entryId(id)), { inside });
  if (!d) throw new UserError("This campaign no longer exists.");
  return d;
}

/** Holds the deal while something about its money or work changes, so two people cannot clash. */
type DealTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function locked(tx: DealTx, id: number, masters: Masters) {
  await holdDeal(tx, entryId(id));
  return one(id, { tx, masters });
}

/* ---------- Deals ---------- */
export async function saveDeal(id: number | null, raw: Values) {
  return run("deals.edit", async (me) => {
    const old = id ? await one(id) : null;
    const { base, custom } = splitCustom(parseFields(await dealFields(old ?? undefined), raw), old?.custom);
    const row = { ...base, custom } as typeof t.deals.$inferInsert;
    noContact("Brief", row.brief, row.title);
    if (row.startsOn && row.dueOn && row.dueOn < row.startsOn) throw new UserError('"All posts live by" is before the start date.');
    if (old) {
      const masters = await getMasters();
      await db.transaction(async (tx) => {
        const now = await locked(tx, old.id, masters);
        if (now.brandId !== row.brandId && now.payments.length)
          throw new UserError("Payments are already recorded for this campaign, so the brand cannot be changed.");
        if (now.stageId !== row.stageId && now.hasMoney && masters.kind(row.stageId!) === "lost")
          throw new UserError("Money is recorded on this campaign. To cancel it, use the stage box at the top of its page.");
        await tx.update(t.deals).set(row).where(eq(t.deals.id, old.id));
      });
      await log(me, `Changed campaign ${row.title}`, "deal", old.id);
      return { message: "Changes saved" };
    }
    const influencerIds = await onlyRealInfluencers(raw.influencerIds);
    const m = await getMasters(),
      s = await getSettings();
    const workTypeId = m.list("work_type")[0]?.id;
    const newId = await db.transaction(async (tx) => {
      const [made] = await tx.insert(t.deals).values(row).returning({ id: t.deals.id });
      if (workTypeId)
        for (const influencerId of influencerIds)
          await tx
            .insert(t.dealItems)
            .values({ dealId: made.id, influencerId, workTypeId, answer: "draft", commissionValue: s.money.commissionPercent });
      return made.id;
    });
    await log(me, `Created campaign ${row.title}`, "deal", newId);
    return { message: "Campaign created", go: `/admin/deals/${newId}` };
  });
}
export async function moveDeal(id: number, stageId: number, sure = false) {
  return run("deals.edit", async (me) => {
    const m = await getMasters(),
      { paymentDays } = (await getSettings()).money;
    const stage = m.list("deal_stage").find((s) => s.id === stageId);
    if (!stage) throw new UserError("That stage no longer exists.");
    const d = await db.transaction(async (tx) => {
      const d = await locked(tx, id, m);
      if (stage.id === d.stageId) return null;
      if (stage.meta.kind === "lost" && d.hasMoney && sure !== true)
        throw new UserError("Money is recorded on this campaign. Confirm that you want to cancel it.");
      const set: Partial<typeof t.deals.$inferInsert> = { stageId };
      if (stage.meta.kind === "active" && !d.paymentDueOn)
        set.paymentDueOn = addDays(d.dueOn && d.dueOn > today() ? d.dueOn : today(), paymentDays);
      await tx.update(t.deals).set(set).where(eq(t.deals.id, d.id));
      return d;
    });
    if (!d) return;
    await notifyBrand(d.brandId, `${d.title}: ${stage.name}`, `/partner/deals/${d.id}`);
    await notifyInfluencers(
      [...new Set(d.items.filter((i) => i.answer === "accepted").map((i) => i.influencerId))],
      `${d.title}: ${stage.name}`,
      "/creator/deals",
    );
    await log(me, `Moved ${d.title} to ${stage.name}`, "deal", d.id);
    return { message: `Moved to ${stage.name}` };
  });
}
export async function removeDeal(id: number) {
  return run("deals.delete", async (me) => {
    const d = await one(id);
    await db.update(t.deals).set({ deletedAt: new Date() }).where(eq(t.deals.id, d.id));
    await log(me, `Moved campaign ${d.title} to the bin`, "deal", d.id);
    return { message: "Campaign moved to the bin", go: "/admin/deals" };
  });
}
export async function saveItem(dealId: number, id: number | null, raw: Values) {
  return run("deals.edit", async (me) => {
    const d = await one(dealId),
      money = can(me, "money.view");
    const old = id ? d.items.find((i) => i.id === id) : null;
    if (id && !old) throw new UserError("This work no longer exists.");
    const v = parseFields(await dealItemFields(money, old ? [old.influencerId, old.workTypeId] : []), raw);
    noContact("What exactly should they do", v.details);
    const { commissionPercent, commissionFixed, ...rest } = v;
    const row = { ...rest, dealId: d.id } as typeof t.dealItems.$inferInsert;
    if (money) {
      const value = v.commissionType === "fixed" ? (commissionFixed ?? 0) : (commissionPercent ?? 0);
      if (v.commissionType === "fixed" && value > v.brandAmount) throw new UserError("The commission is more than what the brand pays.");
      Object.assign(row, { commissionValue: value }, splitLine(v.brandAmount, v.commissionType, value));
    } else if (!old) Object.assign(row, { commissionValue: (await getSettings()).money.commissionPercent });
    const masters = await getMasters();
    await db.transaction(async (tx) => {
      const now = await locked(tx, d.id, masters);
      if (!old) {
        await tx.insert(t.dealItems).values({ ...row, answer: "draft" });
        return;
      }
      if (!now.items.some((i) => i.id === old.id)) throw new UserError("Someone else just removed this work.");
      if (old.influencerId !== row.influencerId) {
        if (now.payments.some((p) => p.influencerId === old.influencerId))
          throw new UserError("A payment was already made to this influencer, so they cannot be swapped.");
        Object.assign(row, { answer: "draft", answerNote: "", postUrl: "", postStatus: "waiting", feedback: "", submittedAt: null });
      }
      await tx.update(t.dealItems).set(row).where(eq(t.dealItems.id, old.id));
    });
    await log(me, `${old ? "Changed" : "Added"} work in ${d.title}`, "deal", d.id);
    return { message: old ? "Work saved" : "Work added" };
  });
}
export async function removeItem(dealId: number, id: number) {
  return run("deals.edit", async (me) => {
    const masters = await getMasters();
    const { d, it } = await db.transaction(async (tx) => {
      const d = await locked(tx, dealId, masters),
        it = d.items.find((i) => i.id === id);
      if (!it) throw new UserError("This work no longer exists.");
      if (
        d.payments.some((p) => p.influencerId === it.influencerId) &&
        d.items.filter((i) => i.influencerId === it.influencerId).length === 1
      )
        throw new UserError("A payment was already made for this work, so it cannot be removed.");
      await tx.delete(t.dealItems).where(eq(t.dealItems.id, it.id));
      return { d, it };
    });
    await log(me, `Removed ${it.name} from ${d.title}`, "deal", d.id);
    return { message: "Work removed" };
  });
}
/** Send the offer, or record an answer given on the phone. */
export async function setAnswer(dealId: number, id: number, answer: "offered" | "accepted" | "declined") {
  return run("deals.edit", async (me) => {
    const masters = await getMasters();
    const { d, it } = await db.transaction(async (tx) => {
      const d = await locked(tx, dealId, masters),
        it = d.items.find((i) => i.id === id);
      if (!it || !["offered", "accepted", "declined"].includes(answer)) throw new UserError("This work no longer exists.");
      if (answer === "declined" && d.payments.some((p) => p.influencerId === it.influencerId))
        throw new UserError("A payment to this influencer is recorded. Remove that record first.");
      await tx.update(t.dealItems).set({ answer }).where(eq(t.dealItems.id, it.id));
      return { d, it };
    });
    if (answer === "offered") await notifyInfluencers([it.influencerId], `New collaboration offer: ${d.title}`, "/creator/requests");
    await log(me, `${it.name}: ${answer === "offered" ? "offer sent" : answer} (${d.title})`, "deal", d.id);
    return { message: answer === "offered" ? `Offer is now in ${it.name}'s login` : `Marked as ${answer}` };
  });
}
const POST_STEPS = ["waiting", "submitted", "shared", "brand_ok", "brand_changes", "changes", "approved"];
/** The office decides every step of a post: check it, show it to the brand, pass changes on, approve it. */
export async function savePost(dealId: number, id: number, raw: Values) {
  return run("deals.edit", async (me) => {
    const v = parseFields(
      [
        { name: "postUrl", label: "Link to the post", type: "url" },
        { name: "postStatus", label: "Status", type: "select", required: true, options: POST_STEPS.map((x) => ({ value: x, label: x })) },
        { name: "feedback", label: "What should the influencer change?", type: "textarea", max: 1000 },
      ],
      raw,
    );
    if (v.postStatus !== "waiting" && !v.postUrl) throw new UserError("Add the link to the post first.");
    if (v.postStatus === "changes" && !v.feedback) throw new UserError("Tell the influencer what should change.");
    noContact("What the influencer should change", v.feedback);
    const masters = await getMasters();
    const { d, it } = await db.transaction(async (tx) => {
      const d = await locked(tx, dealId, masters),
        it = d.items.find((i) => i.id === id);
      if (!it) throw new UserError("This work no longer exists.");
      await tx
        .update(t.dealItems)
        .set({
          postUrl: v.postUrl,
          postStatus: v.postStatus,
          feedback: v.postStatus === "changes" ? v.feedback : "",
          ...(v.postStatus === "shared" ? { brandFeedback: "" } : {}),
          submittedAt: v.postUrl ? (it.submittedAt ?? new Date()) : null,
        })
        .where(eq(t.dealItems.id, it.id));
      return { d, it };
    });
    if (v.postStatus !== it.postStatus) {
      if (v.postStatus === "approved") await notifyInfluencers([it.influencerId], `Your post for ${d.title} is approved`, "/creator/deals");
      if (v.postStatus === "changes")
        await notifyInfluencers([it.influencerId], `Changes asked on your post for ${d.title}`, "/creator/deals");
      if (v.postStatus === "shared")
        await notifyBrand(d.brandId, `A post is ready for you to check in ${d.title}`, `/partner/deals/${d.id}`);
    }
    await log(me, `${it.name}'s post: ${POST_STATUS[v.postStatus].toLowerCase()} (${d.title})`, "deal", d.id);
    return { message: "Post updated" };
  });
}

/* ---------- Who has paid ----------
   The app only remembers what happened. It never moves money, and it stores no bank, card or tax numbers. */
type Direction = "in" | "out" | "back";
export async function addPayment(dealId: number, direction: Direction, influencerId: number | null, raw: Values) {
  return run("money.edit", async (me) => {
    const v = parseFields(await paymentFields(), raw),
      amount = v.amount as number;
    if (!amount || amount < 1) throw new UserError("Enter an amount above zero.");
    if (v.paidOn > today()) throw new UserError("The date is in the future. Record it on the day it happens.");
    if (!["in", "out", "back"].includes(direction) || (direction === "out") !== !!influencerId)
      throw new UserError("Choose who the money came from or went to.");
    const masters = await getMasters();
    const d = await db.transaction(async (tx) => {
      const d = await locked(tx, dealId, masters);
      if (direction === "out") {
        const line = d.totals.byInfluencer.find((x) => x.influencerId === influencerId);
        if (!line) throw new UserError("This influencer is not part of the campaign.");
        if (amount > line.balance)
          throw new UserError(`Only ${rupees(Math.max(line.balance, 0))} is still owed to them for this campaign.`);
      } else if (direction === "in") {
        if (amount > d.totals.toCollect)
          throw new UserError(`The brand owes only ${rupees(Math.max(d.totals.toCollect, 0))} for this campaign.`);
      } else if (amount > d.totals.received)
        throw new UserError(`Only ${rupees(Math.max(d.totals.received, 0))} came from the brand, so no more than that can go back.`);
      await tx.insert(t.payments).values({
        amount,
        paidOn: v.paidOn,
        methodId: v.methodId,
        reference: v.reference,
        note: v.note,
        dealId: d.id,
        direction,
        influencerId,
      });
      return d;
    });
    const who = d.items.find((i) => i.influencerId === influencerId)?.name;
    if (direction === "out")
      await notifyInfluencers([influencerId!], `${rupees(amount)} was paid to you for ${d.title}`, "/creator/earnings");
    else
      await notifyBrand(
        d.brandId,
        direction === "in" ? `We received ${rupees(amount)} for ${d.title}` : `${rupees(amount)} was returned to you for ${d.title}`,
        "/partner/transactions",
      );
    await log(
      me,
      direction === "out"
        ? `Recorded ${rupees(amount)} paid to ${who} for ${d.title}`
        : direction === "in"
          ? `Recorded ${rupees(amount)} from ${d.brand.name} for ${d.title}`
          : `Recorded ${rupees(amount)} returned to ${d.brand.name} for ${d.title}`,
      "deal",
      d.id,
    );
    return { message: "Payment recorded" };
  });
}
/** Someone compared this record with the bank statement. Recording a payment and proving it are two separate things. */
export async function verifyPayment(id: number, yes: boolean) {
  return run("money.edit", async (me) => {
    const [p] = await db
      .update(t.payments)
      .set(yes ? { verifiedAt: new Date(), verifiedBy: me.name } : { verifiedAt: null, verifiedBy: "" })
      .where(and(eq(t.payments.id, entryId(id)), isNull(t.payments.removedAt)))
      .returning();
    if (!p) throw new UserError("This record no longer exists.");
    await log(
      me,
      `${yes ? "Checked" : "Took back the check of"} ${paymentNo(p.id)} (${rupees(p.amount)}) against the bank`,
      "deal",
      p.dealId,
    );
    return { message: yes ? "Marked as checked with the bank" : "Check taken back" };
  });
}
/** Sets where an influencer's money stands and when it is due. Paid and partly paid cannot be chosen: they follow from the records. */
export async function savePayout(dealId: number, influencerId: number, raw: Values) {
  return run("money.edit", async (me) => {
    const v = parseFields(
      [
        { name: "step", label: "Status", type: "select", required: true, options: PAYOUT_STEPS.map((x) => ({ value: x, label: x })) },
        { name: "dueOn", label: "Pay by", type: "date" },
      ],
      raw,
    );
    const d = await one(dealId),
      p = d.people.find((x) => x.influencerId === entryId(influencerId));
    if (!p) throw new UserError("This influencer is not part of the campaign.");
    const row = { step: v.step, dueOn: v.dueOn };
    await db
      .insert(t.payouts)
      .values({ dealId: d.id, influencerId: p.influencerId, ...row })
      .onConflictDoUpdate({ target: [t.payouts.dealId, t.payouts.influencerId], set: row });
    if (v.step !== p.step || v.dueOn !== p.dueOn) {
      await notifyInfluencers(
        [p.influencerId],
        `Payment for ${d.title}: ${PAY_STATE[v.step as keyof typeof PAY_STATE].label.toLowerCase()}${v.dueOn ? `, due ${day(v.dueOn)}` : ""}`,
        "/creator/earnings",
      );
      await log(
        me,
        `${p.name}'s payment: ${PAY_STATE[v.step as keyof typeof PAY_STATE].label.toLowerCase()}${v.dueOn ? `, due ${day(v.dueOn)}` : ""} (${d.title})`,
        "deal",
        d.id,
      );
    }
    return { message: "Payment status saved" };
  });
}
/** The record is crossed out and kept, with the name of the person who did it. */
export async function removePayment(id: number) {
  return run("money.edit", async (me) => {
    const [p] = await db
      .update(t.payments)
      .set({ removedAt: new Date(), removedBy: me.name })
      .where(and(eq(t.payments.id, entryId(id)), isNull(t.payments.removedAt)))
      .returning();
    if (!p) throw new UserError("This record was already removed.");
    await log(
      me,
      `Removed the record of ${rupees(p.amount)} ${p.direction === "in" ? "received" : p.direction === "out" ? "paid out" : "given back"} on ${day(p.paidOn)}`,
      "deal",
      p.dealId,
    );
    return { message: "Record removed. It stays in the list, crossed out." };
  });
}

/* ---------- Shortlists ---------- */
export async function saveShortlist(id: number | null, raw: Values) {
  return run("shortlists.manage", async (me) => {
    const brands = await db.select({ id: t.brands.id }).from(t.brands).where(isNull(t.brands.deletedAt));
    const v = parseFields(
      [
        { name: "title", label: "Title", type: "text", required: true, max: 100 },
        { name: "brandId", label: "For which brand", type: "select", options: brands.map((b) => ({ value: b.id, label: "" })) },
        { name: "message", label: "Message", type: "textarea", max: 600 },
        { name: "expiresOn", label: "Stops working on", type: "date" },
        { name: "active", label: "Link is on", type: "toggle" },
      ],
      raw,
    );
    const influencerIds = await onlyRealInfluencers(raw.influencerIds);
    if (!influencerIds.length) throw new UserError("Pick at least one influencer.");
    const row = { ...v, influencerIds } as typeof t.shortlists.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.shortlists)
          .set(row)
          .where(eq(t.shortlists.id, entryId(id)))
          .returning({ id: t.shortlists.id }),
      );
    else await db.insert(t.shortlists).values({ ...row, token: crypto.randomBytes(9).toString("base64url") });
    await log(me, `${id ? "Changed" : "Created"} shortlist ${row.title}`, "shortlist", id);
    return { message: id ? "Shortlist saved" : "Shortlist ready to share", go: "/admin/shortlists" };
  });
}
export async function removeShortlist(id: number) {
  return run("shortlists.manage", async (me) => {
    const [gone] = await db
      .delete(t.shortlists)
      .where(eq(t.shortlists.id, entryId(id)))
      .returning({ title: t.shortlists.title });
    if (gone) await log(me, `Deleted shortlist ${gone.title}`, "shortlist", id);
    return { message: "Shortlist deleted. Its link no longer works." };
  });
}
