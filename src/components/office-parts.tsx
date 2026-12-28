import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { getMasters } from "@/lib/masters";
import { type Deal } from "@/lib/campaigns";
import { campaignNo, requestNo } from "@/lib/flow";
import { day, rupees, when, dayOf } from "@/lib/format";
import { stateOf } from "@/lib/metrics";
import { Badge, BrandPayBadge, Empty, Panel, PayBadge, answerTone } from "./bits";
import { ANSWERS } from "@/lib/config";

/** What has been done to one entry, by whom and when. */
export async function History({
  entity,
  id,
  money,
  title = "Activity",
  limit = 12,
}: {
  entity: string;
  id: number;
  money: boolean;
  title?: string;
  limit?: number;
}) {
  const rows = (
    await db
      .select()
      .from(t.activity)
      .where(and(eq(t.activity.entity, entity), eq(t.activity.entityId, id)))
      .orderBy(desc(t.activity.id))
      .limit(limit * 2)
  )
    .filter((h) => money || !h.summary.includes("₹"))
    .slice(0, limit);
  return (
    <Panel flush title={title}>
      <ul className="rows">
        {rows.map((h) => (
          <li key={h.id} className="px-4 py-2.5 md:px-5">
            {h.summary}
            <span className="block text-[0.875rem] text-soft">
              {h.userName}, {when(h.createdAt)}
            </span>
          </li>
        ))}
        {!rows.length && <li className="px-4 py-5 text-soft md:px-5">Changes will be listed here.</li>}
      </ul>
    </Panel>
  );
}
/** The requests of one brand or influencer. */
export async function RequestsOf({ brandId, influencerId, limit = 6 }: { brandId?: number; influencerId?: number; limit?: number }) {
  const m = await getMasters(),
    rows = await db
      .select({ r: t.requests, person: t.influencers.name })
      .from(t.requests)
      .leftJoin(t.influencers, eq(t.influencers.id, t.requests.influencerId))
      .where(brandId ? eq(t.requests.brandId, brandId) : eq(t.requests.influencerId, influencerId!))
      .orderBy(desc(t.requests.id));
  return (
    <Panel
      flush
      title="Requests"
      action={
        brandId && rows.length > limit ? (
          <Link className="link text-[0.875rem]" href={`/admin/requests?brand=${brandId}`}>
            See all {rows.length}
          </Link>
        ) : (
          <span className="num text-soft">{rows.length || ""}</span>
        )
      }
    >
      <ul className="rows">
        {rows.slice(0, limit).map(({ r, person }) => {
          const s = stateOf(m, r.state);
          return (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5">
              <div className="min-w-0">
                <Link href={`/admin/requests/${r.id}`} className="open">
                  {r.title || (brandId ? (person ?? "Open question") : r.company)}
                </Link>
                <p className="num text-[0.875rem] text-soft">
                  {requestNo(r.id)}, {day(dayOf(r.createdAt))}
                  {brandId ? person && `, for ${person}` : `, from ${r.company}`}
                </p>
              </div>
              <Badge color={s.color}>{s.name}</Badge>
            </li>
          );
        })}
        {!rows.length && <li className="px-4 py-5 text-soft md:px-5">No requests yet.</li>}
      </ul>
    </Panel>
  );
}
/** The campaigns of one brand, or one influencer's part in them. */
export function CampaignsOf({ deals, influencerId, money }: { deals: Deal[]; influencerId?: number; money: boolean }) {
  if (!deals.length)
    return (
      <Panel flush title="Campaigns">
        <Empty title="No campaigns yet">
          {influencerId ? "Campaigns show up here once this person is added to one." : "Start one from a request, or with New campaign."}
        </Empty>
      </Panel>
    );
  return (
    <Panel flush title="Campaigns" action={<span className="num text-soft">{deals.length}</span>}>
      <table className="grid-table">
        <thead>
          <tr>
            <th>Campaign</th>
            <th>Stage</th>
            {influencerId ? <th>Answer</th> : <th>Posts by</th>}
            {money && (
              <>
                <th className="right">{influencerId ? "Agreed" : "Value"}</th>
                <th>Payment</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {deals.map((d) => {
            const mine = influencerId ? d.people.find((p) => p.influencerId === influencerId) : null,
              it = d.items.find((i) => i.influencerId === influencerId);
            return (
              <tr key={d.id}>
                <td className="lead">
                  <Link href={`/admin/deals/${d.id}`} className="open">
                    {d.title}
                  </Link>
                  <span className="num block text-[0.875rem] text-soft">
                    {campaignNo(d.id)}
                    {influencerId ? `, ${d.brand.name}` : ""}
                  </span>
                </td>
                <td data-label="Stage">
                  <Badge color={d.stage.color}>{d.stage.name}</Badge>
                </td>
                {influencerId ? (
                  <td data-label="Answer">{it && <Badge color={answerTone(it.answer)}>{ANSWERS[it.answer]}</Badge>}</td>
                ) : (
                  <td data-label="Posts by" className="num whitespace-nowrap">
                    {day(d.dueOn)}
                  </td>
                )}
                {money && (
                  <>
                    <td data-label={influencerId ? "Agreed" : "Value"} className="right num">
                      {rupees(influencerId ? (mine?.due ?? 0) : d.totals.total)}
                    </td>
                    <td data-label="Payment">
                      {influencerId ? mine && <PayBadge state={mine.state} /> : <BrandPayBadge state={d.brandState} />}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
