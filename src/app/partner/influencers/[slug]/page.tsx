import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import { isPublic } from "@/lib/public-people";
import { profileOf } from "@/lib/profile";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { PickBar, PickButton } from "@/components/site";
import { ProfileView } from "@/components/profile-view";
import { ChevronLeft } from "lucide-react";
export const metadata = { title: "Influencer" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requirePortal("brand");
  const s = await getSettings(),
    ask = s.modules.requests && s.brandLogin.canRequest,
    [r] = await db
      .select({ id: t.influencers.id })
      .from(t.influencers)
      .where(and(isPublic, eq(t.influencers.slug, (await params).slug))),
    p = r && (await profileOf(r.id, "public"));
  if (!p) notFound();
  return (
    <>
      <Link
        href="/partner/influencers"
        className="-ml-1.5 mb-2 inline-flex min-h-8 items-center gap-0.5 rounded-md pr-2 text-[0.875rem] text-soft hover:text-ink"
      >
        <ChevronLeft size={17} aria-hidden />
        Find influencers
      </Link>
      <ProfileView
        p={p}
        viewer="public"
        actions={
          ask && (
            <>
              <PickButton id={p.id} name={p.name} big />
              <Link href={`/partner/requests/new?with=${p.id}`} className="btn btn-line">
                Request {p.name.split(" ")[0]}
              </Link>
            </>
          )
        }
      />
      {ask && <PickBar portal href="/partner/requests/new" />}
    </>
  );
}
