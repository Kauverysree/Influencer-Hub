/* Building one of these is slow and using it is quick. A dashboard writes thousands of days and amounts, so each is made once. */
export const ZONE = "Asia/Kolkata";
const inr = (decimals: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: decimals, maximumFractionDigits: 2 });
const WHOLE = inr(0),
  WITH_PAISE = inr(2);
const ISO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });
const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MOMENT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: ZONE });
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const sep = (s: string) => s.replace("Sept", "Sep");

export const rupees = (paise: number) => (paise % 100 ? WITH_PAISE : WHOLE).format(paise / 100);

/** ₹1.2L, ₹3.4Cr: for tight spaces like charts */
export function rupeesShort(paise: number) {
  const r = paise / 100,
    a = Math.abs(r);
  const trim = (n: number) => String(Math.round(n * 10) / 10);
  if (a >= 1e7) return `₹${trim(r / 1e7)}Cr`;
  if (a >= 1e5) return `₹${trim(r / 1e5)}L`;
  if (a >= 1e3) return `₹${trim(r / 1e3)}K`;
  return `₹${Math.round(r)}`;
}
export function count(n: number) {
  const trim = (x: number) => String(Math.round(x * 10) / 10);
  if (n >= 1e6) return `${trim(n / 1e6)}M`;
  if (n >= 1e3) return `${trim(n / 1e3)}K`;
  return String(n);
}
/** The day in India at that moment, as 2026-12-28. */
export const dayOf = (d: Date) => ISO_DAY.format(d);
export const today = () => dayOf(new Date());
export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
export const day = (iso: string | null | undefined) => (iso ? sep(DAY.format(new Date(`${iso}T00:00:00Z`))) : "");
export const when = (d: Date) => sep(MOMENT.format(d));
export const monthName = (ym: string) => sep(MONTH.format(new Date(`${ym}-01T00:00:00Z`)));
export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "profile";
/** Opens WhatsApp with the message already typed. Ten-digit numbers are treated as Indian. */
export function whatsappLink(phone: string, message = "") {
  let n = phone.replace(/\D/g, "").replace(/^0+/, "");
  if (n.length === 10) n = `91${n}`;
  return n.length < 8 ? "" : `https://wa.me/${n}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The logins from scripts/add-test-logins.ts can sign in with the short name alone, such as "brand". */
export const fullLogin = (typed: string) => {
  const name = typed.trim();
  return !name || name.includes("@") ? name : `${name}@hub.test`;
};
