import Link from "next/link";
import { asc, desc, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { setBrand } from "@/actions/people";
import { Badge, Empty, PageHead, paged, Pager, statusTone, tone } from "@/components/bits";
import { ActButton, Filters } from "@/components/ui";
import { Logo } from "@/components/avatar";
import { STATUS } from "@/lib/config";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { sum } from "@/lib/metrics";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { plural, rupees } from "@/lib/format";
export const metadata = { title: "Brands" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePerm("brands.view"),
    q = await searchParams,
    m = await getMasters(),
    s = await getSettings(),
    money = can(me, "money.view") && s.modules.deals,
    edit = can(me, "brands.edit"),
    text = (q.q ?? "").toLowerCase();
  const [all, deals] = await Promise.all([
    db.select().from(t.brands).where(isNull(t.brands.deletedAt)).orderBy(desc(t.brands.status), asc(t.brands.sort), asc(t.brands.name)),
    s.modules.deals ? allDeals() : [],
  ]);
  const byBrand = Map.groupBy(deals, (d) => d.brandId);
  /* hidden brands stay out of the everyday list until someone looks for them */
  const hidden = all.filter((r) => r.hidden).length,
    wantHidden = ["hidden", "off"].includes(q.status) || !!text;
  const at = paged(
    all.filter(
      (r) =>
        (!text || `${r.name} ${r.contactName} ${r.phone} ${r.email} ${m.name(r.cityId)}`.toLowerCase().includes(text)) &&
        (!q.industry || r.industryId === Number(q.industry)) &&
        (!q.city || r.cityId === Number(q.city)) &&
        (wantHidden || !r.hidden) &&
        (!q.status ||
          (q.status === "hidden" ? r.hidden : q.status === "off" ? r.hidden || r.status === "inactive" : r.status === q.status)),
    ),
    q,
  );
  return (
    <>
      <PageHead
        title="Brands"
        note={
          <>
            {plural(at.total, "brand")}
            {!wantHidden && hidden > 0 && (
              <>
                , and{" "}
                <Link className="link" href="/admin/brands?status=hidden">
                  {hidden} hidden
                </Link>
              </>
            )}
          </>
        }
      >
        {edit && (
          <Link href="/admin/brands/new" className="btn btn-main">
            Add brand
          </Link>
        )}
      </PageHead>
      <Filters
        search="Search by name, contact or phone"
        selects={[
          { name: "industry", label: "Any industry", options: m.options("industry") },
          { name: "city", label: "Any city", options: m.options("city") },
          {
            name: "status",
            label: "Any status",
            options: [...STATUS, { value: "hidden", label: "Hidden" }, { value: "off", label: "Hidden or inactive" }],
          },
        ]}
      />
      <div className="panel">
        {at.total ? (
          <>
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Brand</th>
                  <th>Contact</th>
                  <th>City</th>
                  <th className="right">Campaigns</th>
                  {money && (
                    <>
                      <th className="right">Received</th>
                      <th className="right">Still owes</th>
                    </>
                  )}
                  <th>Status</th>
                  {edit && (
                    <th className="right">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {at.rows.map((r) => {
                  const mine = byBrand.get(r.id) ?? [],
                    live = mine.filter((d) => d.live),
                    owes = sum(live, (d) => Math.max(d.totals.toCollect, 0));
                  return (
                    <tr key={r.id}>
                      <td className="lead">
                        <div className="flex items-center gap-3">
                          <Logo name={r.name} logo={r.logo} size={38} />
                          <div>
                            <Link href={`/admin/brands/${r.id}`} className="open">
                              {r.name}
                            </Link>
                            <p className="text-[0.875rem] text-soft">{m.name(r.industryId)}</p>
                          </div>
                        </div>
                      </td>
                      <td data-label="Contact">{r.contactName}</td>
                      <td data-label="City">{m.name(r.cityId)}</td>
                      <td data-label="Campaigns" className="right num">
                        {mine.length || ""}
                      </td>
                      {money && (
                        <>
                          <td data-label="Received" className="right num">
                            {live.length ? rupees(sum(live, (d) => d.totals.received)) : ""}
                          </td>
                          <td data-label="Still owes" className="right num">
                            {owes ? rupees(owes) : ""}
                          </td>
                        </>
                      )}
                      <td data-label="Status">
                        <span className="inline-flex gap-1">
                          <Badge color={statusTone(r.status)}>
                            {r.status === "pending" ? "To approve" : r.status === "active" ? "Active" : "Inactive"}
                          </Badge>
                          {r.hidden && <Badge color={tone.calm}>Hidden</Badge>}
                        </span>
                      </td>
                      {edit && (
                        <td className="right act">
                          <ActButton className="btn btn-text btn-small" action={setBrand.bind(null, r.id, { hidden: !r.hidden })}>
                            {r.hidden ? "Unhide" : "Hide"}
                            <span className="sr-only"> {r.name}</span>
                          </ActButton>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pager at={at} path="/admin/brands" q={q} />
          </>
        ) : (
          <Empty title={all.length ? "No brand matches these filters" : "Add your first brand"}>
            {all.length ? "Try fewer filters." : "Brands from website requests can also be saved here with one tap."}
          </Empty>
        )}
      </div>
    </>
  );
}
