import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import { publicInfluencers } from "@/lib/public-people";
import { getSettings } from "@/lib/settings";
import { today } from "@/lib/format";
import { InfluencerCard } from "@/components/site-parts";
import { ProfileView } from "@/components/profile-view";
import { profileOf } from "@/lib/profile";
import { PickBar, PickButton } from "@/components/site";
import { getMe } from "@/lib/session";

export const metadata = { title: "Shortlist", robots: { index: false, follow: false } };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ see?: string }>;
}) {
  const { token } = await params,
    { see } = await searchParams,
    s = await getSettings();
  const [l] = await db.select().from(t.shortlists).where(eq(t.shortlists.token, token));
  if (!l || !l.active || !s.modules.shortlists || (l.expiresOn && l.expiresOn < today())) notFound();
  const people = (
    await publicInfluencers(
      and(inArray(t.influencers.id, l.influencerIds), eq(t.influencers.status, "active"), isNull(t.influencers.deletedAt)),
    )
  ).sort((a, b) => l.influencerIds.indexOf(a.id) - l.influencerIds.indexOf(b.id));
  const ask = (ids: string) => `/request?list=${l.token}${ids ? `&with=${ids}` : ""}`;
  const one = people.find((p) => p.slug === see);
  if (one)
    return (
      <div className="mx-auto max-w-[78rem] px-4 pt-5 md:px-8 md:pt-8">
        <Link href={`/s/${l.token}`} className="link mb-4 inline-block">
          Back to {l.title}
        </Link>
        <ProfileView
          p={(await profileOf(one.id, "public", true))!}
          viewer="public"
          actions={
            s.modules.requests && (
              <>
                <PickButton id={one.id} name={one.name} big />
                <Link href={ask(String(one.id))} className="btn btn-line">
                  Request {one.name.split(" ")[0]}
                </Link>
              </>
            )
          }
        />
        {s.modules.requests && <PickBar href={ask(l.influencerIds.join(","))} />}
      </div>
    );
  if ((await getMe())?.portal !== "admin")
    await db
      .update(t.shortlists)
      .set({ views: sql`${t.shortlists.views} + 1` })
      .where(eq(t.shortlists.id, l.id));
  return (
    <div className="mx-auto max-w-[78rem] px-4 pt-8 md:px-8 md:pt-12">
      <h1 className="display text-[calc(var(--heading-size)*clamp(1.875rem,4vw,2.75rem))]">{l.title}</h1>
      {l.message && <p className="mt-3 max-w-2xl whitespace-pre-line text-[1.0625rem]">{l.message}</p>}
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {people.map((p, i) => (
          <InfluencerCard key={p.id} p={p} href={`/s/${l.token}?see=${p.slug}`} eager={i < 4} />
        ))}
      </div>
      {s.modules.requests && (
        <div className="mt-8">
          <Link href={ask(people.map((p) => p.id).join(","))} className="btn btn-main">
            Ask about everyone on this list
          </Link>
        </div>
      )}
    </div>
  );
}
