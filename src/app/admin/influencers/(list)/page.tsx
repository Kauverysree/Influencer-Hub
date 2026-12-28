import Link from "next/link";
import { asc, desc, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { PeopleTable } from "@/components/admin-client";
import { Empty, PageHead, paged, Pager } from "@/components/bits";
import { Filters } from "@/components/ui";
import { STATUS } from "@/lib/config";
import { allDeals } from "@/lib/campaigns";
import { getMasters } from "@/lib/masters";
import { reachOf } from "@/lib/public-people";
import { moneyNow } from "@/lib/metrics";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { plural } from "@/lib/format";
export const metadata = { title: "Influencers" };
const I = t.influencers;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePerm("influencers.view"),
    q = await searchParams,
    m = await getMasters(),
    s = await getSettings(),
    money = can(me, "money.view") && s.modules.deals;
  const [all, reach, deals] = await Promise.all([
    db
      .select({
        id: I.id,
        name: I.name,
        phone: I.phone,
        email: I.email,
        photo: I.photo,
        cityId: I.cityId,
        nicheIds: I.nicheIds,
        status: I.status,
        visible: I.visible,
        featured: I.featured,
        verifiedAt: I.verifiedAt,
      })
      .from(t.influencers)
      .where(isNull(t.influencers.deletedAt))
      .orderBy(desc(t.influencers.status), asc(t.influencers.sort), asc(t.influencers.name)),
    reachOf(),
    s.modules.deals ? allDeals() : [],
  ]);
  const text = (q.q ?? "").toLowerCase(),
    owed = new Map<number, number>(),
    jobs = new Map<number, number>();
  /* counted once for everyone, instead of going through every campaign again for each row */
  if (money) for (const p of moneyNow(deals).people) owed.set(p.influencerId, (owed.get(p.influencerId) ?? 0) + p.balance);
  for (const d of deals)
    for (const id of new Set(d.items.filter((i) => i.answer !== "declined").map((i) => i.influencerId)))
      jobs.set(id, (jobs.get(id) ?? 0) + 1);
  const at = paged(
    all.filter(
      (r) =>
        (!text || `${r.name} ${r.phone} ${r.email} ${m.name(r.cityId)} ${m.names(r.nicheIds).join(" ")}`.toLowerCase().includes(text)) &&
        (!q.niche || r.nicheIds.includes(Number(q.niche))) &&
        (!q.city || r.cityId === Number(q.city)) &&
        (!q.status || (q.status === "off" ? r.status === "inactive" || (r.status === "active" && !r.visible) : r.status === q.status)) &&
        (!q.show || String(r.visible) === q.show),
    ),
    q,
  );
  const edit = can(me, "influencers.edit");
  return (
    <>
      <PageHead title="Influencers" note={plural(at.total, "influencer")}>
        {edit && (
          <>
            <Link href="/admin/influencers/import" className="btn btn-line">
              Add from Excel
            </Link>
            <Link href="/admin/influencers/new" className="btn btn-main">
              Add influencer
            </Link>
          </>
        )}
      </PageHead>
      <Filters
        search="Search by name, phone, niche or city"
        selects={[
          { name: "niche", label: "Any niche", options: m.options("niche") },
          { name: "city", label: "Any city", options: m.options("city") },
          { name: "status", label: "Any status", options: [...STATUS, { value: "off", label: "Hidden or inactive" }] },
          {
            name: "show",
            label: "Visible or hidden",
            options: [
              { value: "true", label: "Visible to brands" },
              { value: "false", label: "Hidden from brands" },
            ],
          },
        ]}
      />
      <div className="panel">
        {at.total ? (
          <>
            <PeopleTable
              key={at.page}
              money={money}
              canEdit={edit}
              canDelete={can(me, "influencers.delete")}
              rows={at.rows.map((r) => ({
                id: r.id,
                name: r.name,
                photo: r.photo,
                niches: m.names(r.nicheIds).join(", "),
                city: m.name(r.cityId),
                followers: reach.get(r.id) ?? 0,
                visible: r.visible,
                featured: r.featured,
                verified: !!r.verifiedAt,
                status: r.status,
                campaigns: jobs.get(r.id) ?? 0,
                owed: money ? (owed.get(r.id) ?? 0) : null,
              }))}
            />
            <Pager at={at} path="/admin/influencers" q={q} />
          </>
        ) : (
          <Empty title={all.length ? "No one matches these filters" : "Add your first influencer"}>
            {all.length ? "Try fewer filters." : "Add them one by one, or paste your whole Excel list at once."}
          </Empty>
        )}
      </div>
    </>
  );
}
