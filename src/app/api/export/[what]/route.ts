import { asc, eq, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { reachOf } from "@/lib/public-people";
import { can, getMe } from "@/lib/session";
import { campaignNo, paymentNo, requestNo } from "@/lib/flow";
import { today, dayOf } from "@/lib/format";
import { readPeriod, stateOf, within } from "@/lib/metrics";
import { ANSWERS, POST_STATUS } from "@/lib/config";

/* A leading =, +, - or @ would run as a formula in Excel, so it is made plain text. */
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const amount = (paise: number) => paise / 100;

export async function GET(req: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params,
    me = await getMe();
  if (!can(me, "reports.view")) return new Response("Your login does not allow downloads.", { status: 403 });
  const money = can(me, "money.view"),
    m = await getMasters();
  let rows: unknown[][] = [];
  if (what === "influencers" && can(me, "influencers.view")) {
    const list = await db.select().from(t.influencers).where(isNull(t.influencers.deletedAt)).orderBy(asc(t.influencers.name));
    const reach = await reachOf();
    rows = [
      ["name", "phone", "whatsapp", "email", "city", "niche", "language", "status", "on website", "followers"],
      ...list.map((i) => [
        i.name,
        i.phone,
        i.whatsapp,
        i.email,
        m.name(i.cityId),
        m.names(i.nicheIds).join("; "),
        m.names(i.languageIds).join("; "),
        i.status,
        i.visible ? "yes" : "no",
        reach.get(i.id) ?? 0,
      ]),
    ];
  } else if (what === "brands" && can(me, "brands.view")) {
    const list = await db.select().from(t.brands).where(isNull(t.brands.deletedAt)).orderBy(asc(t.brands.name));
    rows = [
      ["name", "contact", "phone", "email", "industry", "city", "status"],
      ...list.map((b) => [b.name, b.contactName, b.phone, b.email, m.name(b.industryId), m.name(b.cityId), b.status]),
    ];
  } else if (what === "requests" && can(me, "requests.manage")) {
    const list = await db
      .select({ r: t.requests, person: t.influencers.name })
      .from(t.requests)
      .leftJoin(t.influencers, eq(t.influencers.id, t.requests.influencerId))
      .orderBy(asc(t.requests.id));
    rows = [
      [
        "number",
        "received",
        "brand",
        "contact",
        "phone",
        "influencer",
        "campaign",
        "work",
        "quantity",
        "needed by",
        "step",
        "remarks",
        ...(money ? ["budget", "brand pays", "influencer gets"] : []),
      ],
      ...list.map(({ r, person }) => [
        requestNo(r.id),
        dayOf(r.createdAt),
        r.company,
        r.name,
        r.phone,
        person,
        r.title,
        m.name(r.workTypeId),
        r.quantity,
        r.neededBy,
        stateOf(m, r.state).name,
        r.notes,
        ...(money ? [r.budget, r.brandPrice, r.offerAmount].map((x) => (x === null ? "" : amount(x))) : []),
      ]),
    ];
  } else if (what === "campaigns" && can(me, "deals.view")) {
    const list = await allDeals();
    rows = [
      [
        "number",
        "campaign",
        "brand",
        "stage",
        "starts",
        "posts due",
        "influencer",
        "work",
        "quantity",
        "answer",
        "post",
        ...(money ? ["brand pays", "commission", "influencer gets"] : []),
      ],
      ...list.flatMap((d) =>
        (d.items.length ? d.items : [null]).map((i) => [
          campaignNo(d.id),
          d.title,
          d.brand.name,
          d.stage.name,
          d.startsOn,
          d.dueOn,
          i?.name,
          i?.workType,
          i?.quantity,
          i ? ANSWERS[i.answer] : "",
          i ? POST_STATUS[i.postStatus] : "",
          ...(money && i ? [amount(i.brandAmount), amount(i.commissionAmount), amount(i.influencerAmount)] : []),
        ]),
      ),
    ];
  } else if (what === "payments" && money) {
    const q = Object.fromEntries(new URL(req.url).searchParams),
      period = readPeriod(q.range ? q : { range: "all" }),
      list = await allDeals();
    rows = [
      ["number", "date", "type", "campaign", "from or to", "amount", "method", "reference", "checked with bank", "note", "removed"],
      ...list.flatMap((d) =>
        d.records
          .filter((p) => within(period, p.paidOn))
          .map((p) => [
            paymentNo(p.id),
            p.paidOn,
            p.direction === "in" ? "Received" : p.direction === "out" ? "Paid out" : "Returned",
            d.title,
            p.direction !== "out" ? d.brand.name : d.items.find((i) => i.influencerId === p.influencerId)?.name,
            amount(p.amount),
            m.name(p.methodId),
            p.reference,
            p.verifiedAt ? `yes, by ${p.verifiedBy}` : "no",
            p.note,
            p.removedAt ? `yes, by ${p.removedBy}` : "",
          ]),
      ),
    ];
  } else return new Response("Not available", { status: 404 });
  return new Response("\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${what}-${today()}.csv"` },
  });
}
