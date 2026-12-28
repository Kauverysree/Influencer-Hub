/* The rules of the request flow and of payment statuses. No database here, so tests can check every case. */

/* ---------- Requests: brand -> office -> influencer -> office ---------- */
export type RequestState = "new" | "info" | "approved" | "accepted" | "declined" | "campaign" | "rejected" | "withdrawn";
export type RequestStep = "ask" | "reply" | "approve" | "reject" | "withdraw" | "accept" | "decline" | "campaign" | "reopen";
/** Which step may be taken from where, by whom, and where it leads. Anything not listed is refused. */
export const REQUEST_FLOW: Record<RequestStep, { by: "office" | "brand" | "influencer"; from: RequestState[]; to: RequestState }> = {
  ask: { by: "office", from: ["new", "info"], to: "info" },
  reply: { by: "brand", from: ["info"], to: "new" },
  approve: { by: "office", from: ["new", "info", "approved"], to: "approved" },
  reject: { by: "office", from: ["new", "info", "approved", "accepted", "declined"], to: "rejected" },
  withdraw: { by: "brand", from: ["new", "info"], to: "withdrawn" },
  accept: { by: "influencer", from: ["approved"], to: "accepted" },
  decline: { by: "influencer", from: ["approved"], to: "declined" },
  campaign: { by: "office", from: ["accepted"], to: "campaign" },
  reopen: { by: "office", from: ["rejected", "declined", "withdrawn"], to: "new" },
};
export const canStep = (step: RequestStep, state: string) => REQUEST_FLOW[step].from.includes(state as RequestState);
/** What an influencer may ever see: only requests the office has approved. */
export const SEEN_BY_INFLUENCER: RequestState[] = ["approved", "accepted", "declined", "campaign"];
/** For counting: where a request stands from the office's point of view. */
export const requestGroup = (state: string) =>
  state === "new" || state === "info" ? "pending" : state === "rejected" || state === "withdrawn" ? "rejected" : "approved";

/* ---------- Payments ---------- */
export type PayState = "not_initiated" | "pending_approval" | "approved" | "processing" | "partial" | "paid" | "overdue" | "cancelled";
/**
 * The status of one influencer's money for one campaign. The office sets the step by hand,
 * but paid, partly paid and overdue always follow from the recorded payments and the date.
 */
export function payoutState(x: {
  step: string;
  due: number;
  paid: number;
  dueOn: string | null;
  today: string;
  cancelled: boolean;
}): PayState {
  if (x.due > 0 && x.paid >= x.due) return "paid";
  if (x.cancelled || x.step === "cancelled") return "cancelled";
  if (x.due > 0 && x.dueOn && x.dueOn < x.today) return "overdue";
  if (x.paid > 0) return "partial";
  return (["pending_approval", "approved", "processing"].includes(x.step) ? x.step : "not_initiated") as PayState;
}
export type BrandPayState = "not_due" | "pending" | "partial" | "paid" | "overdue" | "cancelled";
export function brandPayState(x: {
  price: number;
  received: number;
  dueOn: string | null;
  today: string;
  live: boolean;
  cancelled: boolean;
}): BrandPayState {
  if (x.cancelled) return "cancelled";
  if (!x.live) return "not_due";
  if (x.price > 0 && x.received >= x.price) return "paid";
  if (x.dueOn && x.dueOn < x.today) return "overdue";
  return x.received > 0 ? "partial" : "pending";
}

/* ---------- No direct contact ---------- */
/**
 * Finds a phone number, an email address or a personal account in a text that will be read by the other side.
 * Brands and influencers only ever reach each other through the office.
 */
export function contactIn(text: string): string {
  const mail = /[^\s@]+\s?(?:@|[([]\s?at\s?[)\]])\s?[^\s@]+\.[a-z]{2,}/i.exec(text);
  if (mail) return mail[0];
  const link = /\b(?:wa\.me|whatsapp\.com|t\.me|telegram\.me|instagram\.com|facebook\.com|fb\.com|m\.me)\/\S+/i.exec(text);
  if (link) return link[0];
  const handle = /(?:^|\s)@[a-z0-9_.]{3,}/i.exec(text);
  if (handle) return handle[0].trim();
  for (const m of text.matchAll(/\+?\d[\d\s().-]{7,}\d/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 13 && !/^\d{4}-\d{2}-\d{2}/.test(m[0].trim())) return m[0].trim();
  }
  return "";
}

/* ---------- Reference numbers people can read out ---------- */
const pad = (n: number) => String(n).padStart(4, "0");
export const requestNo = (id: number) => `REQ-${pad(id)}`;
export const campaignNo = (id: number) => `CMP-${pad(id)}`;
export const paymentNo = (id: number) => `TXN-${pad(id)}`;
