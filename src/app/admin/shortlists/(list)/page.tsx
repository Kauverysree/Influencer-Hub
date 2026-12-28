import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removeShortlist } from "@/actions/deals";
import { SendMessage } from "@/components/admin-client";
import { Badge, Empty, PageHead, tone } from "@/components/bits";
import { ActButton, CopyButton } from "@/components/ui";
import { requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { day, plural, today } from "@/lib/format";
export const metadata = { title: "Shortlists" };
export default async function Page() {
  await requirePerm("shortlists.manage");
  const s = await getSettings(),
    now = today();
  const rows = await db
    .select({ l: t.shortlists, brand: t.brands })
    .from(t.shortlists)
    .leftJoin(t.brands, eq(t.brands.id, t.shortlists.brandId))
    .orderBy(desc(t.shortlists.id));
  const templates = s.modules.templates
    ? await db
        .select()
        .from(t.templates)
        .where(and(eq(t.templates.audience, "brand"), eq(t.templates.active, true)))
        .orderBy(desc(eq(t.templates.name, "Share a shortlist")), asc(t.templates.sort))
    : [];
  return (
    <>
      <PageHead
        title="Shortlists"
        note="Pick a few influencers for one brand and share a private link. Hidden influencers can be included too."
      >
        <Link href="/admin/shortlists/new" className="btn btn-main">
          New shortlist
        </Link>
      </PageHead>
      <div className="panel rows">
        {rows.map(({ l, brand }) => {
          const ended = !!l.expiresOn && l.expiresOn < now,
            on = l.active && !ended;
          return (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 md:px-5">
              <div>
                <p className="title text-[1rem]">{l.title}</p>
                <p className="text-soft">
                  {[brand && `For ${brand.name}`, plural(l.influencerIds.length, "influencer"), `opened ${plural(l.views, "time")}`]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <Badge color={on ? tone.good : tone.calm}>
                  {on ? (l.expiresOn ? `Works until ${day(l.expiresOn)}` : "Link works") : ended ? "Link has ended" : "Link is off"}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {on && (
                  <>
                    <SendMessage
                      className="btn btn-main btn-small"
                      label="Send"
                      phone={brand?.whatsapp || brand?.phone || ""}
                      templates={templates}
                      words={{ name: brand?.contactName || brand?.name || "", business: s.brand.name, link: `/s/${l.token}` }}
                    />
                    <CopyButton text={`/s/${l.token}`}>Copy link</CopyButton>
                    <Link href={`/s/${l.token}`} target="_blank" className="btn btn-line btn-small">
                      Open
                    </Link>
                  </>
                )}
                <Link href={`/admin/shortlists/${l.id}`} className="btn btn-text btn-small">
                  Change
                </Link>
                <ActButton
                  className="btn btn-text btn-small text-bad"
                  title="Delete this shortlist?"
                  confirm="Its link stops working for everyone."
                  action={removeShortlist.bind(null, l.id)}
                >
                  Delete
                </ActButton>
              </div>
            </div>
          );
        })}
        {!rows.length && (
          <Empty title="No shortlists yet">Instead of sending ten Instagram links on WhatsApp, send the brand one clean page.</Empty>
        )}
      </div>
    </>
  );
}
