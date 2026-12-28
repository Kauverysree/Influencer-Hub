import Link from "next/link";
import { and, asc, count, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { REQUEST_STATES } from "@/db/schema";
import { Badge, Empty, PageHead, pageOf, Pager, Tabs } from "@/components/bits";
import { Avatar } from "@/components/avatar";
import { Filters } from "@/components/ui";
import { getMasters } from "@/lib/masters";
import { requestGroup, requestNo } from "@/lib/flow";
import { day, rupees, dayOf } from "@/lib/format";
import { requestStates, stateOf } from "@/lib/metrics";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { redirect } from "next/navigation";
export const metadata = { title: "Requests" };
const R = t.requests;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePerm("requests.manage"),
    q = await searchParams,
    m = await getMasters(),
    text = (q.q ?? "").trim(),
    money = can(me, "money.view");
  if (!(await getSettings()).modules.requests) redirect("/admin");
  const like = `%${text.replace(/[%_\\]/g, "\\$&")}%`,
    group = ["pending", "approved", "rejected"].includes(q.group) ? q.group : "all";
  const number = sql`'REQ-' || lpad(${R.id}::text, greatest(4, length(${R.id}::text)), '0')`;
  const found = and(
    text
      ? sql`concat_ws(' ', ${number}, ${R.company}, ${R.name}, ${R.phone}, ${t.influencers.name}, ${R.title}, ${R.message}) ilike ${like}`
      : undefined,
    q.state ? eq(R.state, q.state) : undefined,
    Number(q.brand) ? eq(R.brandId, Number(q.brand)) : undefined,
  );
  const inGroup =
    group === "all"
      ? undefined
      : inArray(
          R.state,
          REQUEST_STATES.filter((x) => requestGroup(x) === group),
        );
  const [states, senders] = await Promise.all([
    db
      .select({ state: R.state, count: count() })
      .from(R)
      .leftJoin(t.influencers, eq(t.influencers.id, R.influencerId))
      .where(found)
      .groupBy(R.state),
    db
      .selectDistinctOn([R.brandId], { value: R.brandId, label: R.company })
      .from(R)
      .where(isNotNull(R.brandId))
      .orderBy(R.brandId, asc(R.id)),
  ]);
  const n = { total: 0, pending: 0, approved: 0, rejected: 0 };
  for (const x of states) {
    n.total += x.count;
    n[requestGroup(x.state)] += x.count;
  }
  const at = pageOf(group === "all" ? n.total : n[group as "pending"], q),
    any = n.total > 0 || (await db.select({ id: R.id }).from(R).limit(1)).length > 0;
  const rows = at.total
    ? await db
        .select({ r: R, person: t.influencers.name, photo: t.influencers.photo })
        .from(R)
        .leftJoin(t.influencers, eq(t.influencers.id, R.influencerId))
        .where(and(found, inGroup))
        .orderBy(desc(R.id))
        .limit(at.size)
        .offset((at.page - 1) * at.size)
    : [];
  const tab = (g?: string) => {
    const p = new URLSearchParams(q);
    p.delete("page");
    g ? p.set("group", g) : p.delete("group");
    return `/admin/requests${p.size ? `?${p}` : ""}`;
  };
  const brands = senders.map((x) => ({ value: x.value!, label: x.label })).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <PageHead
        title="Requests"
        note="A brand asks, you decide, then the influencer answers. Nobody sees the other side's contact details."
      />
      <Tabs
        now={group}
        items={[
          { key: "all", label: "All", count: n.total, href: tab() },
          { key: "pending", label: "Pending", count: n.pending, href: tab("pending") },
          { key: "approved", label: "Approved", count: n.approved, href: tab("approved") },
          { key: "rejected", label: "Rejected or taken back", count: n.rejected, href: tab("rejected") },
        ]}
      />
      <Filters
        search="Search by number, brand or influencer"
        selects={[
          { name: "state", label: "Any step", options: requestStates(m).map((s) => ({ value: s.state, label: s.name })) },
          { name: "brand", label: "Any brand", options: brands },
        ]}
      />
      <div className="panel">
        {at.total ? (
          <>
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Brand</th>
                  <th>Influencer</th>
                  <th>Received</th>
                  <th>Step</th>
                  {money && <th className="right">Amount</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ r, person, photo }) => {
                  const s = stateOf(m, r.state),
                    amount = r.brandPrice ?? r.budget;
                  return (
                    <tr key={r.id}>
                      <td className="lead">
                        <Link href={`/admin/requests/${r.id}`} className="open num">
                          {requestNo(r.id)}
                        </Link>
                        <span className="block text-[0.875rem] text-soft">
                          {r.title || `${r.quantity > 1 ? `${r.quantity} × ` : ""}${m.name(r.workTypeId) || "Open question"}`}
                        </span>
                      </td>
                      <td data-label="Brand">{r.company}</td>
                      <td data-label="Influencer">
                        {person ? (
                          <span className="inline-flex items-center gap-2">
                            <Avatar name={person} photo={photo} size={26} />
                            {person}
                          </span>
                        ) : (
                          <span className="text-soft">Not chosen yet</span>
                        )}
                      </td>
                      <td data-label="Received" className="num whitespace-nowrap">
                        {day(dayOf(r.createdAt))}
                      </td>
                      <td data-label="Step">
                        <Badge color={s.color}>{s.name}</Badge>
                      </td>
                      {money && (
                        <td data-label="Amount" className="right num">
                          {amount ? rupees(amount) : ""}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pager at={at} path="/admin/requests" q={q} />
          </>
        ) : (
          <Empty title={any ? "No request matches" : "No requests yet"}>
            {any
              ? "Try another step or fewer filters."
              : "When a brand asks for an influencer on the website or in its login, it lands here first."}
          </Empty>
        )}
      </div>
    </>
  );
}
