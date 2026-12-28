import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removeMyRate, removeMySocial, saveMyProfile, saveMyRate, saveMySocial } from "@/actions/outside";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { getMasters, spreadCustom } from "@/lib/masters";
import { influencerFields, profileFields } from "@/lib/forms";
import { only, type Field } from "@/lib/fields";
import { count, day, rupees } from "@/lib/format";
import { profileOf } from "@/lib/profile";
import { Empty, PageHead, Panel, Tabs } from "@/components/bits";
import { ActButton, DialogButton } from "@/components/ui";
import { SmartForm } from "@/components/form";
import { ProfileView } from "@/components/profile-view";
export const metadata = { title: "My profile" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    m = await getMasters(),
    id = me.influencerId!,
    edit = s.influencerLogin.canEditProfile,
    want = (await searchParams).tab ?? "view",
    tab = edit ? want : "view";
  const tabs = edit && (
    <Tabs
      now={tab}
      items={[
        { key: "view", label: "My page", href: "/creator/profile" },
        { key: "edit", label: "Edit", href: "/creator/profile?tab=edit" },
        { key: "social", label: "Social media", href: "/creator/profile?tab=social" },
        { key: "prices", label: "Prices", href: "/creator/profile?tab=prices" },
      ]}
    />
  );
  if (tab === "view") {
    const p = (await profileOf(id, "own"))!;
    return (
      <>
        {tabs || <p className="note mb-4">Call us if something here needs to change.</p>}
        <ProfileView
          p={p}
          viewer="own"
          actions={
            <>
              {edit && (
                <Link href="/creator/profile?tab=edit" className="btn btn-main btn-small">
                  Edit profile
                </Link>
              )}
              {p.visible && p.status === "active" && s.modules.website && (
                <Link href={`/influencers/${p.slug}`} target="_blank" className="btn btn-line btn-small">
                  See what brands see
                </Link>
              )}
            </>
          }
        />
      </>
    );
  }
  const [r] = await db.select().from(t.influencers).where(eq(t.influencers.id, id));
  if (tab === "edit") {
    const f = await influencerFields(r, true);
    return (
      <>
        <PageHead title="My profile" />
        {tabs}
        <div className="panel max-w-3xl p-5 md:p-6">
          <SmartForm
            sticky
            fields={f}
            initial={only(f, { ...r, ...spreadCustom(r.custom) })}
            submit="Save profile"
            action={saveMyProfile}
          />
        </div>
      </>
    );
  }
  if (tab === "prices") {
    const rates = await db
      .select()
      .from(t.rates)
      .where(and(eq(t.rates.influencerId, id), eq(t.rates.side, "own")))
      .orderBy(asc(t.rates.id));
    const f: Field[] = [
      {
        name: "workTypeId",
        label: "Type of work",
        type: "select",
        options: m.options(
          "work_type",
          rates.map((x) => x.workTypeId),
        ),
        required: true,
      },
      { name: "amount", label: "You ask for", type: "money", required: true },
      { name: "note", label: "Note", type: "text", max: 150, wide: true, placeholder: "Includes one round of changes" },
    ];
    return (
      <>
        <PageHead title="My profile" />
        {tabs}
        <div className="max-w-3xl">
          <Panel
            flush
            title="What you ask for"
            note="Only the office sees this. It helps them make offers that suit you."
            action={
              <DialogButton className="btn btn-main btn-small" label="Add price" title="Add a price">
                <SmartForm fields={f} submit="Add price" action={saveMyRate.bind(null, null)} />
              </DialogButton>
            }
          >
            <ul className="rows">
              {rates.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                  <div>
                    <p className="font-medium">{m.name(x.workTypeId)}</p>
                    {x.note && <p className="text-[0.875rem] text-soft">{x.note}</p>}
                  </div>
                  <div className="flex items-center">
                    <span className="num mr-2 font-semibold">{rupees(x.amount)}</span>
                    <DialogButton className="btn btn-text btn-small" label="Change" title="Change price">
                      <SmartForm fields={f} initial={x} action={saveMyRate.bind(null, x.id)} />
                    </DialogButton>
                    <ActButton
                      className="btn btn-text btn-small text-bad"
                      title="Delete this price?"
                      confirm="The office no longer sees it."
                      action={removeMyRate.bind(null, x.id)}
                    >
                      Delete
                    </ActButton>
                  </div>
                </li>
              ))}
              {!rates.length && (
                <li>
                  <Empty title="No prices yet">Add what you ask for a reel, a story or a video.</Empty>
                </li>
              )}
            </ul>
          </Panel>
        </div>
      </>
    );
  }
  const socials = await db.select().from(t.profiles).where(eq(t.profiles.influencerId, id)).orderBy(asc(t.profiles.id)),
    pf = await profileFields();
  return (
    <>
      <PageHead title="My profile" />
      {tabs}
      <div className="max-w-3xl">
        <Panel
          flush
          title="Social media"
          note="Update your numbers once a month. Brands look at these first."
          action={
            <DialogButton className="btn btn-main btn-small" label="Add account" title="Add a social account">
              <SmartForm fields={pf} initial={{ visible: true }} submit="Add account" action={saveMySocial.bind(null, null)} />
            </DialogButton>
          }
        >
          <ul className="rows">
            {socials.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                <div>
                  <p className="font-medium">
                    {m.name(x.platformId)} <span className="font-normal text-soft">{x.handle}</span>
                  </p>
                  <p className="num text-[0.875rem] text-soft">
                    {count(x.followers)} followers. Updated {day(x.updatedAt.toISOString().slice(0, 10))}
                  </p>
                </div>
                <div className="flex">
                  <DialogButton className="btn btn-text btn-small" label="Update numbers" title={`Update ${m.name(x.platformId)}`}>
                    <SmartForm fields={pf} initial={x} action={saveMySocial.bind(null, x.id)} />
                  </DialogButton>
                  <ActButton
                    className="btn btn-text btn-small text-bad"
                    title="Delete this account?"
                    confirm="Brands will no longer see it."
                    action={removeMySocial.bind(null, x.id)}
                  >
                    Delete
                  </ActButton>
                </div>
              </li>
            ))}
            {!socials.length && (
              <li>
                <Empty title="Add your social media">Brands want to see your reach.</Empty>
              </li>
            )}
          </ul>
        </Panel>
      </div>
    </>
  );
}
