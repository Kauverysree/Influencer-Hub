import Link from "next/link";
import { DealBoard } from "@/components/admin-client";
import { Badge, BrandPayBadge, Empty, PageHead, paged, Pager } from "@/components/bits";
import { Filters } from "@/components/ui";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { campaignNo } from "@/lib/flow";
import { KIND_NAMES } from "@/lib/metrics";
import { billable } from "@/lib/money";
import { can, requirePerm } from "@/lib/session";
import { day, plural, rupees } from "@/lib/format";
import { Columns3, Rows3 } from "lucide-react";
export const metadata = { title: "Campaigns" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePerm("deals.view"),
    q = await searchParams,
    m = await getMasters(),
    all = await allDeals(),
    money = can(me, "money.view"),
    edit = can(me, "deals.edit"),
    text = (q.q ?? "").toLowerCase(),
    list = q.view === "list";
  const deals = all.filter(
    (d) =>
      (!text || `${campaignNo(d.id)} ${d.title} ${d.brand.name} ${d.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(text)) &&
      (!q.brand || d.brandId === Number(q.brand)) &&
      (!q.stage || d.stageId === Number(q.stage)) &&
      (!q.kind || d.stage.kind === q.kind),
  );
  const people = (d: (typeof deals)[number]) => [
    ...new Map(d.items.map((i) => [i.influencerId, { name: i.name, photo: i.photo }])).values(),
  ];
  const stages = m.items
    .filter((s) => s.type === "deal_stage" && (s.active || all.some((d) => d.stageId === s.id)))
    .map((s) => ({ id: s.id, name: s.name, color: s.color ?? "#D0CBDD" }));
  const brands = [...new Map(all.map((d) => [d.brandId, d.brand.name]))]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const view = (to: "list" | "board") => {
    const p = new URLSearchParams(q);
    p.delete("page");
    to === "list" ? p.set("view", "list") : p.delete("view");
    return `/admin/deals${p.size ? `?${p}` : ""}`;
  };
  /* The board draws only the newest few of each stage. The rest are counted here and open in the list. */
  const seen: Record<number, number> = {},
    more: Record<number, { count: number; sum: number; href: string }> = {},
    cards = list
      ? []
      : deals.filter((d) => {
          seen[d.stageId] = (seen[d.stageId] ?? 0) + 1;
          if (seen[d.stageId] <= 25) return true;
          const x = (more[d.stageId] ??= {
            count: 0,
            sum: 0,
            href: `/admin/deals?${new URLSearchParams({ ...q, view: "list", stage: String(d.stageId) })}`,
          });
          x.count += 1;
          x.sum += money ? d.totals.total : 0;
          return false;
        });
  const at = paged(deals, q),
    Side = ({ to, label, Icon }: { to: "list" | "board"; label: string; Icon: typeof Rows3 }) => {
      const on = (to === "list") === list;
      return (
        <Link
          href={view(to)}
          aria-current={on ? "true" : undefined}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.875rem] ${on ? "bg-tint font-semibold text-brand-ink" : "text-soft hover:text-ink"}`}
        >
          <Icon size={16} aria-hidden />
          {label}
        </Link>
      );
    };
  return (
    <>
      <PageHead title="Campaigns" note={plural(deals.length, "campaign")}>
        <div className="flex rounded-lg border border-[#cdd1db] bg-white p-[3px]" role="group" aria-label="View">
          <Side to="board" label="Board" Icon={Columns3} />
          <Side to="list" label="List" Icon={Rows3} />
        </div>
        {edit && (
          <Link href="/admin/deals/new" className="btn btn-main">
            New campaign
          </Link>
        )}
      </PageHead>
      <Filters
        search="Search campaigns, brands or influencers"
        selects={[
          { name: "brand", label: "Any brand", options: brands },
          { name: "kind", label: "Any progress", options: Object.entries(KIND_NAMES).map(([value, label]) => ({ value, label })) },
          ...(list ? [{ name: "stage", label: "Any stage", options: stages.map((s) => ({ value: s.id, label: s.name })) }] : []),
        ]}
      />
      {!all.length ? (
        <div className="panel">
          <Empty title="Create your first campaign">
            A campaign is one job for one brand. It can have many influencers in it, each with their own price and commission.
          </Empty>
        </div>
      ) : !list ? (
        <DealBoard
          stages={stages}
          canEdit={edit}
          more={more}
          deals={cards.map((d) => ({
            id: d.id,
            no: campaignNo(d.id),
            title: d.title,
            brand: d.brand.name,
            people: people(d),
            total: money ? d.totals.total : null,
            due: d.dueOn ? `Posts by ${day(d.dueOn)}` : "",
            late: money && d.collectLate ? "Brand payment is late" : "",
            stageId: d.stageId,
          }))}
        />
      ) : (
        <div className="panel">
          {at.total ? (
            <>
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Brand</th>
                    <th>Stage</th>
                    <th>Posts done</th>
                    <th>Posts by</th>
                    {money && (
                      <>
                        <th className="right">Value</th>
                        <th>Brand payment</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {at.rows.map((d) => {
                    const b = billable(d.items);
                    return (
                      <tr key={d.id}>
                        <td className="lead">
                          <Link href={`/admin/deals/${d.id}`} className="open">
                            {d.title}
                          </Link>
                          <span className="num block text-[0.875rem] text-soft">{campaignNo(d.id)}</span>
                        </td>
                        <td data-label="Brand">{d.brand.name}</td>
                        <td data-label="Stage">
                          <Badge color={d.stage.color}>{d.stage.name}</Badge>
                        </td>
                        <td data-label="Posts done" className="num">
                          {b.length ? `${b.filter((i) => i.postStatus === "approved").length} of ${b.length}` : ""}
                        </td>
                        <td data-label="Posts by" className="num whitespace-nowrap">
                          {day(d.dueOn)}
                        </td>
                        {money && (
                          <>
                            <td data-label="Value" className="right num">
                              {rupees(d.totals.total)}
                            </td>
                            <td data-label="Brand payment">
                              <BrandPayBadge state={d.brandState} />
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pager at={at} path="/admin/deals" q={q} />
            </>
          ) : (
            <Empty title="No campaign matches">Try fewer filters.</Empty>
          )}
        </div>
      )}
    </>
  );
}
