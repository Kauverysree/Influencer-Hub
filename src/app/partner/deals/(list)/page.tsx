import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForBrand } from "@/lib/portal-data";
import { campaignNo } from "@/lib/flow";
import { day, rupees } from "@/lib/format";
import { KIND_NAMES } from "@/lib/metrics";
import { Badge, BrandPayBadge, Empty, PageHead, paged, Pager } from "@/components/bits";
import { Filters } from "@/components/ui";
export const metadata = { title: "Campaigns" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    q = await searchParams,
    text = (q.q ?? "").toLowerCase(),
    money = s.brandLogin.seeMoney;
  if (!s.modules.deals) redirect("/partner");
  const all = await dealsForBrand(me.brandId!),
    at = paged(
      all.filter(
        (d) =>
          (!text || `${campaignNo(d.id)} ${d.title} ${d.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(text)) &&
          (!q.kind || d.stage.kind === q.kind),
      ),
      q,
    );
  return (
    <>
      <PageHead title="Campaigns" />
      <Filters
        search="Search by campaign or influencer"
        selects={[{ name: "kind", label: "Any progress", options: Object.entries(KIND_NAMES).map(([value, label]) => ({ value, label })) }]}
      />
      <div className="panel">
        {at.total ? (
          <>
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Stage</th>
                  <th>Influencers</th>
                  <th>Posts done</th>
                  <th>Posts by</th>
                  {money && (
                    <>
                      <th className="right">Price</th>
                      <th className="right">Left to pay</th>
                      <th>Payment</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {at.rows.map((d) => (
                  <tr key={d.id}>
                    <td className="lead">
                      <Link href={`/partner/deals/${d.id}`} className="open">
                        {d.title}
                      </Link>
                      <span className="num block text-[0.875rem] text-soft">{campaignNo(d.id)}</span>
                    </td>
                    <td data-label="Stage">
                      <Badge color={d.stage.color}>{d.stage.name}</Badge>
                    </td>
                    <td data-label="Influencers">{[...new Set(d.items.map((i) => i.name))].join(", ")}</td>
                    <td data-label="Posts done" className="num">
                      {d.items.length ? `${d.items.filter((i) => i.post === "approved").length} of ${d.items.length}` : ""}
                    </td>
                    <td data-label="Posts by" className="num whitespace-nowrap">
                      {day(d.dueOn)}
                    </td>
                    {money && (
                      <>
                        <td data-label="Price" className="right num">
                          {rupees(d.total)}
                        </td>
                        <td data-label="Left to pay" className="right num">
                          {d.live ? rupees(d.left) : ""}
                        </td>
                        <td data-label="Payment">
                          <BrandPayBadge state={d.payState} />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager at={at} path="/partner/deals" q={q} />
          </>
        ) : (
          <Empty title={all.length ? "No campaign matches" : "No campaigns yet"}>
            {all.length ? "Try fewer filters." : "Once an influencer says yes to your request, your campaign shows up here."}
          </Empty>
        )}
      </div>
    </>
  );
}
