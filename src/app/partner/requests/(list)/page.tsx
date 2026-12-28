import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { requestsForBrand } from "@/lib/portal-data";
import { requestGroup } from "@/lib/flow";
import { day, rupees, dayOf } from "@/lib/format";
import { countRequests } from "@/lib/metrics";
import { Empty, PageHead, paged, Pager, Tabs } from "@/components/bits";
import { Avatar } from "@/components/avatar";
import { RequestStep } from "@/components/brand-parts";
import { Filters } from "@/components/ui";
export const metadata = { title: "Requests" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    q = await searchParams,
    text = (q.q ?? "").toLowerCase();
  if (!s.modules.requests) redirect("/partner");
  const all = await requestsForBrand(me.brandId!),
    found = all.filter((r) => !text || `${r.no} ${r.title} ${r.person ?? ""} ${r.message}`.toLowerCase().includes(text)),
    n = countRequests(found),
    group = ["pending", "approved", "rejected"].includes(q.group) ? q.group : "all",
    at = paged(
      found.filter((r) => group === "all" || requestGroup(r.state) === group),
      q,
    );
  const tab = (g?: string) => {
    const p = new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(g ? { group: g } : {}) });
    return `/partner/requests${p.size ? `?${p}` : ""}`;
  };
  return (
    <>
      <PageHead title="Requests" note="You ask, we check, then the influencer answers. We handle every call.">
        {s.brandLogin.canRequest && (
          <Link href="/partner/requests/new" className="btn btn-main">
            New request
          </Link>
        )}
      </PageHead>
      <Tabs
        now={group}
        items={[
          { key: "all", label: "All", count: n.total, href: tab() },
          { key: "pending", label: "Pending", count: n.pending, href: tab("pending") },
          { key: "approved", label: "Approved", count: n.approved, href: tab("approved") },
          { key: "rejected", label: "Rejected or taken back", count: n.rejected, href: tab("rejected") },
        ]}
      />
      {all.length > 5 && <Filters search="Search by number, campaign or influencer" />}
      <div className="panel">
        {at.total ? (
          <>
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Influencer</th>
                  <th>Work</th>
                  <th>Sent</th>
                  <th>Needed by</th>
                  <th>Status</th>
                  <th className="right">{s.brandLogin.seeMoney ? "Price or budget" : "Budget"}</th>
                </tr>
              </thead>
              <tbody>
                {at.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="lead">
                      <Link href={`/partner/requests/${r.id}`} className="open">
                        {r.title || r.message.slice(0, 48)}
                      </Link>
                      <span className="num block text-[0.875rem] text-soft">{r.no}</span>
                    </td>
                    <td data-label="Influencer">
                      {r.person ? (
                        <span className="inline-flex items-center gap-2">
                          <Avatar name={r.person} photo={r.photo} size={26} />
                          {r.person}
                        </span>
                      ) : (
                        <span className="text-soft">We suggest someone</span>
                      )}
                    </td>
                    <td data-label="Work">
                      {r.quantity > 1 && `${r.quantity} × `}
                      {r.work}
                    </td>
                    <td data-label="Sent" className="num whitespace-nowrap">
                      {day(dayOf(r.createdAt))}
                    </td>
                    <td data-label="Needed by" className="num whitespace-nowrap">
                      {day(r.neededBy)}
                    </td>
                    <td data-label="Status">
                      <RequestStep state={r.state} />
                    </td>
                    <td data-label="Price or budget" className="right num">
                      {s.brandLogin.seeMoney && r.price ? rupees(r.price) : r.budget ? rupees(r.budget) : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager at={at} path="/partner/requests" q={q} />
          </>
        ) : (
          <Empty
            title={all.length ? "Nothing here" : "No requests yet"}
            action={
              !all.length &&
              s.brandLogin.canRequest && (
                <Link href="/partner/influencers" className="btn btn-line">
                  Find influencers
                </Link>
              )
            }
          >
            {all.length ? "Choose another tab." : "Add influencers to your list, then tell us what you want to promote."}
          </Empty>
        )}
      </div>
    </>
  );
}
