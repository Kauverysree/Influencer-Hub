import Link from "next/link";
import { and, desc, ilike, not, or } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { can, requirePerm } from "@/lib/session";
import { when } from "@/lib/format";
import { Empty, PageHead } from "@/components/bits";
import { Filters } from "@/components/ui";
export const metadata = { title: "Activity" };
const SIZE = 60;
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const me = await requirePerm("activity.view");
  const q = await searchParams,
    page = Math.max(1, Math.floor(Number(q.page)) || 1),
    like = q.q ? `%${q.q.replace(/[%_\\]/g, "\\$&")}%` : "";
  const rows = await db
    .select()
    .from(t.activity)
    .where(
      and(
        can(me, "money.view") ? undefined : not(ilike(t.activity.summary, "%₹%")),
        like ? or(ilike(t.activity.summary, like), ilike(t.activity.userName, like)) : undefined,
      ),
    )
    .orderBy(desc(t.activity.id))
    .limit(SIZE + 1)
    .offset((page - 1) * SIZE);
  const url = (p: number) => `/admin/activity?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), page: String(p) })}`;
  return (
    <>
      <PageHead title="Activity" note="Who changed what, and when." />
      <Filters search="Search by person or change" />
      <ul className="panel rows">
        {rows.slice(0, SIZE).map((r) => (
          <li key={r.id} className="flex flex-wrap justify-between gap-x-6 px-4 py-2.5 md:px-5">
            <span>{r.summary}</span>
            <span className="text-soft">
              {r.userName}, {when(r.createdAt)}
            </span>
          </li>
        ))}
        {!rows.length && (
          <li>
            <Empty title="Nothing to show" />
          </li>
        )}
      </ul>
      <div className="mt-4 flex justify-between">
        {page > 1 ? (
          <Link href={url(page - 1)} className="btn btn-line">
            Newer
          </Link>
        ) : (
          <span />
        )}
        {rows.length > SIZE && (
          <Link href={url(page + 1)} className="btn btn-line">
            Older
          </Link>
        )}
      </div>
    </>
  );
}
