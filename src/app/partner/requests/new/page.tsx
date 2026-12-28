import { and, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { schema as t } from "@/db";
import { getMasters } from "@/lib/masters";
import { isPublic, publicInfluencers } from "@/lib/public-people";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { PageHead } from "@/components/bits";
import { RequestForm } from "@/components/site";
export const metadata = { title: "New request" };
export default async function Page({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  await requirePortal("brand");
  const s = await getSettings(),
    ids = ((await searchParams).with ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 30);
  if (!s.modules.requests || !s.brandLogin.canRequest) redirect("/partner/requests");
  const people = ids.length ? await publicInfluencers(and(isPublic, inArray(t.influencers.id, ids))) : [];
  return (
    <>
      <PageHead
        back={{ href: "/partner/requests", label: "Requests" }}
        title="New request"
        note="Tell us what you need. There is no charge for asking."
      />
      <div className="panel max-w-3xl p-5 md:p-6">
        <RequestForm signedIn preset={people.map((p) => ({ id: p.id, name: p.name }))} work={(await getMasters()).options("work_type")} />
      </div>
    </>
  );
}
