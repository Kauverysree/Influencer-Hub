/* Every money rule in the app lives here, and is covered by tests/unit.test.ts. Amounts are in paise. */
export type StageKind = "enquiry" | "active" | "done" | "lost";
export type MoneyItem = { influencerId: number; brandAmount: number; commissionAmount: number; influencerAmount: number; answer: string };
export type MoneyPayment = { direction: string; influencerId: number | null; amount: number };

/** Splits what the brand pays into the agency's commission and the influencer's share. */
export function splitLine(brandAmount: number, type: string, value: number) {
  const raw = type === "fixed" ? value : (brandAmount * value) / 100;
  const commissionAmount = Math.min(Math.max(Math.round(raw), 0), brandAmount);
  return { commissionAmount, influencerAmount: brandAmount - commissionAmount };
}
/** Work the influencer declined is never billed. */
export const billable = <T extends { answer: string }>(items: T[]) => items.filter((i) => i.answer !== "declined");
export const isLive = (kind: string) => kind === "active" || kind === "done";

export function dealTotals(items: MoneyItem[], payments: MoneyPayment[]) {
  const lines = billable(items);
  const sum = <T>(list: T[], pick: (t: T) => number) => list.reduce((a, t) => a + pick(t), 0);
  const paid = (direction: string) =>
    sum(
      payments.filter((p) => p.direction === direction),
      (p) => p.amount,
    );
  const total = sum(lines, (i) => i.brandAmount);
  const commission = sum(lines, (i) => i.commissionAmount);
  const influencerTotal = sum(lines, (i) => i.influencerAmount);
  const received = paid("in") - paid("back");
  const outs = payments.filter((p) => p.direction === "out");
  const people = new Set([...lines.map((i) => i.influencerId), ...outs.map((p) => p.influencerId!)]);
  const byInfluencer = [...people].map((influencerId) => {
    const due = sum(
      lines.filter((i) => i.influencerId === influencerId),
      (i) => i.influencerAmount,
    );
    const paid = sum(
      outs.filter((p) => p.influencerId === influencerId),
      (p) => p.amount,
    );
    return { influencerId, due, paid, balance: due - paid };
  });
  const paidOut = paid("out");
  return {
    total,
    commission,
    influencerTotal,
    received,
    toCollect: total - received,
    paidOut,
    toPay: influencerTotal - paidOut,
    byInfluencer,
  };
}
