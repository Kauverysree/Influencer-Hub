import Link from "next/link";
import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema as t } from "@/db";
import { seenMessages, writeFromOffice } from "@/actions/messages";
import { Avatar, Logo } from "@/components/avatar";
import { Empty, PageHead } from "@/components/bits";
import { Chat, Jump } from "@/components/chat";
import { Filters } from "@/components/ui";
import { threadOf } from "@/lib/messages";
import { when } from "@/lib/format";
import { requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { ChevronLeft } from "lucide-react";
export const metadata = { title: "Messages" };
/** How many conversations are listed at once. */
const MOST = 60;
const M = t.messages;
export default async function Page({ searchParams }: { searchParams: Promise<{ brand?: string; influencer?: string; q?: string }> }) {
  await requirePerm("requests.manage");
  if (!(await getSettings()).modules.requests) redirect("/admin");
  const q = await searchParams;
  const text = (q.q ?? "").trim().slice(0, 80),
    like = `%${text.replace(/[%_\\]/g, "\\$&")}%`;
  const last = db.selectDistinctOn([M.brandId, M.influencerId]).from(M).orderBy(M.brandId, M.influencerId, desc(M.id)).as("last");
  const [threads, unread, count] = await Promise.all([
    db
      .select({
        x: {
          id: last.id,
          brandId: last.brandId,
          influencerId: last.influencerId,
          fromOffice: last.fromOffice,
          body: last.body,
          createdAt: last.createdAt,
        },
        brand: { id: t.brands.id, name: t.brands.name, photo: t.brands.logo },
        person: { id: t.influencers.id, name: t.influencers.name, photo: t.influencers.photo },
      })
      .from(last)
      .leftJoin(t.brands, eq(t.brands.id, last.brandId))
      .leftJoin(t.influencers, eq(t.influencers.id, last.influencerId))
      .where(
        and(
          isNull(t.brands.deletedAt),
          isNull(t.influencers.deletedAt),
          text ? or(ilike(t.brands.name, like), ilike(t.influencers.name, like)) : undefined,
        ),
      )
      .orderBy(desc(last.id))
      .limit(MOST + 1),
    db
      .select({ brandId: M.brandId, influencerId: M.influencerId, n: sql<number>`count(*)::int` })
      .from(M)
      .where(and(eq(M.fromOffice, false), isNull(M.readAt)))
      .groupBy(M.brandId, M.influencerId),
    Promise.all([db.$count(t.brands, isNull(t.brands.deletedAt)), db.$count(t.influencers, isNull(t.influencers.deletedAt))]),
  ]);
  /* a short list to pick from while the office is small; with more names than that, searching is quicker */
  const few = count[0] + count[1] <= 200,
    pick = few || text;
  const [brands, people] = pick
    ? await Promise.all([
        db
          .select({ id: t.brands.id, name: t.brands.name })
          .from(t.brands)
          .where(and(isNull(t.brands.deletedAt), few ? undefined : ilike(t.brands.name, like)))
          .orderBy(asc(t.brands.name))
          .limit(few ? 200 : 30),
        db
          .select({ id: t.influencers.id, name: t.influencers.name })
          .from(t.influencers)
          .where(and(isNull(t.influencers.deletedAt), few ? undefined : ilike(t.influencers.name, like)))
          .orderBy(asc(t.influencers.name))
          .limit(few ? 200 : 30),
      ])
    : [[], []];
  const list = threads.slice(0, MOST).map(({ x, brand, person }) => ({
    x,
    p: brand ?? person,
    fresh: unread.find((u) => u.brandId === x.brandId && u.influencerId === x.influencerId)?.n ?? 0,
  }));
  const side = Number(q.brand)
    ? ({ brandId: Number(q.brand) } as const)
    : Number(q.influencer)
      ? ({ influencerId: Number(q.influencer) } as const)
      : null;
  const [open] = !side
    ? []
    : "brandId" in side
      ? await db
          .select({ id: t.brands.id, name: t.brands.name, photo: t.brands.logo })
          .from(t.brands)
          .where(and(eq(t.brands.id, side.brandId!), isNull(t.brands.deletedAt)))
      : await db
          .select({ id: t.influencers.id, name: t.influencers.name, photo: t.influencers.photo })
          .from(t.influencers)
          .where(and(eq(t.influencers.id, side.influencerId!), isNull(t.influencers.deletedAt)));
  const keep = text ? `&q=${encodeURIComponent(text)}` : "";
  const Face = ({ brand, p, size }: { brand: boolean; p: { name: string; photo: string | null }; size: number }) =>
    brand ? <Logo name={p.name} logo={p.photo} size={size} /> : <Avatar name={p.name} photo={p.photo} size={size} />;
  return (
    <>
      {open && <h1 className="sr-only lg:hidden">Messages with {open.name}</h1>}
      <div className={open ? "max-lg:hidden" : ""}>
        <PageHead title="Messages" note="Brands and influencers can write only to you, never to each other.">
          {pick && (
            <Jump
              label={few ? "Write to someone" : "Write to one of these"}
              className="!w-auto"
              options={[
                ...brands.map((b) => ({ href: `/admin/messages?brand=${b.id}`, label: `${b.name} (brand)` })),
                ...people.map((p) => ({ href: `/admin/messages?influencer=${p.id}`, label: `${p.name} (influencer)` })),
              ]}
            />
          )}
        </PageHead>
        <Filters search={few ? "Search conversations" : "Search by name to find a conversation or start one"} />
      </div>
      <div className="panel grid overflow-hidden lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ul
          className={`rows overflow-y-auto border-line lg:max-h-[min(calc(68dvh+3.75rem),43.75rem)] lg:border-r ${open ? "max-lg:hidden" : ""}`}
        >
          {list.map(({ x, p, fresh }) => {
            const on = !!open && !!side && ("brandId" in side ? x.brandId === open.id : x.influencerId === open.id),
              href = x.brandId ? `brand=${x.brandId}` : `influencer=${x.influencerId}`;
            return (
              <li key={x.id}>
                <Link
                  href={`/admin/messages?${href}${keep}`}
                  aria-current={on ? "true" : undefined}
                  className={`flex items-center gap-3 px-4 py-2.5 focus-visible:outline-offset-[-2px] ${on ? "bg-tint" : "hover:bg-page"}`}
                >
                  <Face brand={!!x.brandId} p={p!} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate ${fresh ? "font-semibold" : "font-medium"}`}>{p!.name}</span>
                      <span className="shrink-0 text-[0.75rem] text-soft">{when(x.createdAt)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="flex-1 truncate text-[0.875rem] text-soft">
                        {x.fromOffice && "You: "}
                        {x.body}
                      </span>
                      {fresh > 0 && (
                        <span
                          className="num grid h-5 min-w-5 place-items-center rounded-md bg-brand px-1.5 text-xs font-semibold text-on-brand"
                          aria-label={`${fresh} new`}
                        >
                          {fresh}
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {threads.length > MOST && (
            <li className="px-4 py-3 text-[0.875rem] text-soft">These are the newest {MOST}. Search by name for an older one.</li>
          )}
          {!list.length && (
            <li>
              <Empty title={text ? "No conversation with this name" : "No messages yet"}>
                {few
                  ? "Pick a brand or an influencer above to write the first one."
                  : "Search for a name, then pick it above to write the first message."}
              </Empty>
            </li>
          )}
        </ul>
        <div className={open ? "" : "max-lg:hidden"}>
          {open && side ? (
            <>
              <div className="flex h-15 items-center gap-3 border-b border-line px-4 md:px-5">
                <Link href="/admin/messages" aria-label="Back to all messages" className="btn btn-text btn-icon -ml-2 !text-ink lg:hidden">
                  <ChevronLeft size={20} />
                </Link>
                <Face brand={"brandId" in side} p={open} size={34} />
                <div className="min-w-0">
                  <Link
                    href={"brandId" in side ? `/admin/brands/${open.id}` : `/admin/influencers/${open.id}`}
                    className="open block truncate leading-tight"
                  >
                    {open.name}
                  </Link>
                  <p className="text-[0.8125rem] leading-tight text-soft">{"brandId" in side ? "Brand" : "Influencer"}</p>
                </div>
              </div>
              <Chat
                key={`${JSON.stringify(side)}`}
                tall
                lines={await threadOf(side as { brandId: number }, "office")}
                send={writeFromOffice.bind(null, side)}
                seen={seenMessages.bind(null, side)}
                start={`Nothing yet. Your message shows up in ${open.name}'s login.`}
              />
            </>
          ) : (
            <div className="grid h-full min-h-80 place-items-center">
              <p className="text-soft">Choose a conversation.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
