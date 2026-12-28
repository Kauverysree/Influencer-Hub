import { desc, isNotNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema as t } from "@/db";
import { purge, restore } from "@/actions/people";
import { can, requirePortal } from "@/lib/session";
import { when } from "@/lib/format";
import { Empty, PageHead } from "@/components/bits";
import { ActButton } from "@/components/ui";
export const metadata = { title: "Bin" };
export default async function Page() {
  const me = await requirePortal("admin");
  const ok = { influencer: can(me, "influencers.delete"), brand: can(me, "brands.delete"), deal: can(me, "deals.delete") };
  if (!ok.influencer && !ok.brand && !ok.deal) redirect("/admin?denied=1");
  const rows = [
    ...(ok.influencer
      ? (await db.select().from(t.influencers).where(isNotNull(t.influencers.deletedAt)).orderBy(desc(t.influencers.deletedAt))).map(
          (x) => ({ kind: "influencer" as const, word: "Influencer", id: x.id, name: x.name, at: x.deletedAt! }),
        )
      : []),
    ...(ok.brand
      ? (await db.select().from(t.brands).where(isNotNull(t.brands.deletedAt)).orderBy(desc(t.brands.deletedAt))).map((x) => ({
          kind: "brand" as const,
          word: "Brand",
          id: x.id,
          name: x.name,
          at: x.deletedAt!,
        }))
      : []),
    ...(ok.deal
      ? (await db.select().from(t.deals).where(isNotNull(t.deals.deletedAt)).orderBy(desc(t.deals.deletedAt))).map((x) => ({
          kind: "deal" as const,
          word: "Campaign",
          id: x.id,
          name: x.title,
          at: x.deletedAt!,
        }))
      : []),
  ].sort((a, b) => +b.at - +a.at);
  return (
    <>
      <PageHead title="Bin" note="Deleted influencers, brands and campaigns wait here. Restore them, or delete them for good." />
      <div className="panel rows">
        {rows.map((r) => (
          <div key={`${r.kind}${r.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
            <div>
              <p className="font-medium">{r.name}</p>
              <p className="text-[0.875rem] text-soft">
                {r.word}, deleted {when(r.at)}
              </p>
            </div>
            <div className="flex gap-1">
              <ActButton className="btn btn-line btn-small" action={restore.bind(null, r.kind, r.id)}>
                Restore
              </ActButton>
              <ActButton
                className="btn btn-text btn-small text-bad"
                title={`Delete ${r.name} for good?`}
                confirm="This cannot be undone."
                confirmLabel="Delete for good"
                action={purge.bind(null, r.kind, r.id)}
              >
                Delete for good
              </ActButton>
            </div>
          </div>
        ))}
        {!rows.length && <Empty title="The bin is empty" />}
      </div>
    </>
  );
}
