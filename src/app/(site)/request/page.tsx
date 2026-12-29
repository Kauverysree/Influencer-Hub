import { and, inArray, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, schema as t } from "@/db";
import { getMasters } from "@/lib/masters";
import { isPublic, publicInfluencers } from "@/lib/public-people";
import { getSettings, hasPrivacy } from "@/lib/settings";
import { getMe } from "@/lib/session";
import { RequestForm } from "@/components/site";

export const metadata = { title: "Send a request" };
export default async function Page({ searchParams }: { searchParams: Promise<{ with?: string; list?: string }> }) {
  const q = await searchParams,
    s = await getSettings(),
    me = await getMe();
  if (me?.portal === "brand" && !q.list && s.modules.requests)
    redirect(`/partner/requests/new${q.with ? `?with=${encodeURIComponent(q.with)}` : ""}`);
  if (!s.modules.requests || (!s.modules.website && me?.portal !== "brand")) notFound();
  const ids = (q.with ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 30);
  const [list] = q.list
    ? await db
        .select()
        .from(t.shortlists)
        .where(and(eq(t.shortlists.token, q.list), eq(t.shortlists.active, true)))
    : [];
  const allowed = ids.filter((i) => list?.influencerIds.includes(i));
  const people = ids.length ? await publicInfluencers(and(isPublic, inArray(t.influencers.id, ids))) : [];
  const extra = allowed.length ? await publicInfluencers(inArray(t.influencers.id, allowed)) : [];
  const preset = [...people, ...extra.filter((e) => !people.some((p) => p.id === e.id))].map((p) => ({ id: p.id, name: p.name }));
  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 md:pt-12">
      <h1 className="display text-[calc(var(--heading-size)*clamp(1.875rem,4vw,2.75rem))]">Send a request</h1>
      <p className="mb-6 mt-2 text-soft">Tell us what you need. There is no charge for asking.</p>
      <div className="panel p-5 md:p-7">
        <RequestForm
          work={(await getMasters()).options("work_type")}
          privacy={await hasPrivacy()}
          preset={preset}
          token={list?.token}
          signedIn={me?.portal === "brand" && s.brandLogin.canRequest && !list}
        />
      </div>
    </div>
  );
}
