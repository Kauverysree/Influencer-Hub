import Link from "next/link";
import { and, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { Avatar, Logo } from "@/components/avatar";
import { Empty, PageHead, Panel } from "@/components/bits";
import { campaignNo, paymentNo, requestNo } from "@/lib/flow";
import { day, rupees } from "@/lib/format";
import { can, requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { Search } from "lucide-react";
import type { ReactNode } from "react";
export const metadata = { title: "Search" };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requirePortal("admin"),
    mod = (await getSettings()).modules,
    q = ((await searchParams).q ?? "").trim().slice(0, 80),
    like = `%${q.replace(/[%_\\]/g, "\\$&")}%`,
    code = /^(req|cmp|txn)-?0*(\d{1,8})$/i.exec(q),
    no = (k: string) => (code?.[1].toLowerCase() === k ? Number(code[2]) : 0),
    ok = q.length > 1;
  const [people, brands, campaigns, requests, payments] = !ok
    ? [[], [], [], [], []]
    : await Promise.all([
        can(me, "influencers.view")
          ? db
              .select()
              .from(t.influencers)
              .where(
                and(
                  isNull(t.influencers.deletedAt),
                  or(ilike(t.influencers.name, like), ilike(t.influencers.phone, like), ilike(t.influencers.email, like)),
                ),
              )
              .limit(8)
          : [],
        can(me, "brands.view")
          ? db
              .select()
              .from(t.brands)
              .where(
                and(
                  isNull(t.brands.deletedAt),
                  or(
                    ilike(t.brands.name, like),
                    ilike(t.brands.contactName, like),
                    ilike(t.brands.phone, like),
                    ilike(t.brands.email, like),
                  ),
                ),
              )
              .limit(8)
          : [],
        mod.deals && can(me, "deals.view")
          ? db
              .select({ id: t.deals.id, title: t.deals.title, brand: t.brands.name })
              .from(t.deals)
              .innerJoin(t.brands, eq(t.brands.id, t.deals.brandId))
              .where(and(isNull(t.deals.deletedAt), or(ilike(t.deals.title, like), ilike(t.brands.name, like), eq(t.deals.id, no("cmp")))))
              .limit(8)
          : [],
        mod.requests && can(me, "requests.manage")
          ? db
              .select()
              .from(t.requests)
              .where(
                or(
                  ilike(t.requests.title, like),
                  ilike(t.requests.company, like),
                  ilike(t.requests.message, like),
                  eq(t.requests.id, no("req")),
                ),
              )
              .orderBy(sql`${t.requests.id} desc`)
              .limit(8)
          : [],
        mod.deals && can(me, "money.view")
          ? db
              .select({
                id: t.payments.id,
                amount: t.payments.amount,
                paidOn: t.payments.paidOn,
                reference: t.payments.reference,
                dealId: t.payments.dealId,
                title: t.deals.title,
              })
              .from(t.payments)
              .innerJoin(t.deals, eq(t.deals.id, t.payments.dealId))
              .where(or(ilike(t.payments.reference, like), eq(t.payments.id, no("txn"))))
              .limit(8)
          : [],
      ]);
  const Hit = ({ href, icon, title, sub }: { href: string; icon?: ReactNode; title: string; sub: string }) => (
    <li>
      <Link href={href} className="flex min-h-13 items-center gap-3 px-4 py-2 hover:bg-page md:px-5">
        {icon}
        <span className="min-w-0">
          <span className="block font-medium">{title}</span>
          <span className="block truncate text-[0.875rem] text-soft">{sub}</span>
        </span>
      </Link>
    </li>
  );
  const none = ok && ![people, brands, campaigns, requests, payments].some((l) => l.length);
  return (
    <>
      <PageHead title="Search" />
      <form role="search" aria-label="Search this page" className="mb-5 flex max-w-xl gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search everything</span>
          <Search size={17} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input
            key={q}
            name="q"
            type="search"
            autoFocus
            defaultValue={q}
            minLength={2}
            required
            className="input !pl-9"
            placeholder="A name, phone, campaign or number like REQ-0012"
          />
        </label>
        <button className="btn btn-main">Search</button>
      </form>
      {none && (
        <div className="panel">
          <Empty title={`Nothing found for "${q}"`}>Try part of the name, or a number such as CMP-0004.</Empty>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {people.length > 0 && (
          <Panel flush title="Influencers">
            <ul className="rows">
              {people.map((p) => (
                <Hit
                  key={p.id}
                  href={`/admin/influencers/${p.id}`}
                  icon={<Avatar name={p.name} photo={p.photo} size={34} />}
                  title={p.name}
                  sub={p.tagline || p.phone}
                />
              ))}
            </ul>
          </Panel>
        )}
        {brands.length > 0 && (
          <Panel flush title="Brands">
            <ul className="rows">
              {brands.map((b) => (
                <Hit
                  key={b.id}
                  href={`/admin/brands/${b.id}`}
                  icon={<Logo name={b.name} logo={b.logo} size={34} />}
                  title={b.name}
                  sub={[b.contactName, b.phone].filter(Boolean).join(", ")}
                />
              ))}
            </ul>
          </Panel>
        )}
        {campaigns.length > 0 && (
          <Panel flush title="Campaigns">
            <ul className="rows">
              {campaigns.map((d) => (
                <Hit key={d.id} href={`/admin/deals/${d.id}`} title={d.title} sub={`${campaignNo(d.id)}, ${d.brand}`} />
              ))}
            </ul>
          </Panel>
        )}
        {requests.length > 0 && (
          <Panel flush title="Requests">
            <ul className="rows">
              {requests.map((r) => (
                <Hit
                  key={r.id}
                  href={`/admin/requests/${r.id}`}
                  title={r.title || `Request from ${r.company}`}
                  sub={`${requestNo(r.id)}, ${r.company}`}
                />
              ))}
            </ul>
          </Panel>
        )}
        {payments.length > 0 && (
          <Panel flush title="Payments">
            <ul className="rows">
              {payments.map((p) => (
                <Hit
                  key={p.id}
                  href={`/admin/deals/${p.dealId}#payments`}
                  title={`${paymentNo(p.id)}, ${rupees(p.amount)}`}
                  sub={[day(p.paidOn), p.title, p.reference].filter(Boolean).join(", ")}
                />
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
