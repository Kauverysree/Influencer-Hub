import { desc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removeMyWork, saveMyWork } from "@/actions/outside";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { getMasters } from "@/lib/masters";
import { workFields } from "@/lib/forms";
import { count } from "@/lib/format";
import { Badge, Empty, PageHead, tone } from "@/components/bits";
import { ActButton, DialogButton } from "@/components/ui";
import { SmartForm } from "@/components/form";
export const metadata = { title: "Portfolio" };
export default async function Page() {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    m = await getMasters(),
    f = await workFields(true),
    add = s.influencerLogin.canAddWork;
  const rows = await db.select().from(t.works).where(eq(t.works.influencerId, me.influencerId!)).orderBy(desc(t.works.id));
  return (
    <>
      <PageHead title="Portfolio" note="Your best posts. Brands look at these first.">
        {add && (
          <DialogButton wide className="btn btn-main" label="Add work" title="Add your work">
            <SmartForm fields={f} submit="Add work" action={saveMyWork.bind(null, null)} />
          </DialogButton>
        )}
      </PageHead>
      <ul className="panel rows">
        {rows.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5">
            {w.image && <img src={w.image} alt="" className="h-14 w-[4.5rem] rounded-md object-cover" />}
            <div className="min-w-48 flex-1">
              <p className="font-medium">
                {w.url ? (
                  <a className="open" href={w.url} target="_blank" rel="noopener noreferrer">
                    {w.title}
                  </a>
                ) : (
                  w.title
                )}
              </p>
              <p className="text-[0.875rem] text-soft">
                {[w.brandName && `For ${w.brandName}`, m.name(w.platformId), w.views ? `${count(w.views)} views` : ""]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <Badge color={!w.approved ? tone.warn : w.visible ? tone.good : tone.calm}>
              {!w.approved ? "Being checked" : w.visible ? "Brands can see it" : "Hidden"}
            </Badge>
            {add && (
              <div className="flex">
                <DialogButton wide className="btn btn-text btn-small" label="Change" title="Change this work">
                  <SmartForm fields={f} initial={w} action={saveMyWork.bind(null, w.id)} />
                </DialogButton>
                <ActButton
                  className="btn btn-text btn-small text-bad"
                  title="Delete this work?"
                  confirm="It is removed from your profile for good."
                  action={removeMyWork.bind(null, w.id)}
                >
                  Delete
                </ActButton>
              </div>
            )}
          </li>
        ))}
        {!rows.length && (
          <li>
            <Empty title="No work added yet">Add two or three posts you are proud of, with their view counts.</Empty>
          </li>
        )}
      </ul>
    </>
  );
}
