import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import {
  removeInfluencer,
  removeProfile,
  removeRate,
  removeWork,
  saveInfluencer,
  saveProfile,
  saveRate,
  saveWork,
  setInfluencer,
  setWork,
} from "@/actions/people";
import { getMasters, spreadCustom } from "@/lib/masters";
import { influencerFields, profileFields, workFields } from "@/lib/forms";
import { loadDeals } from "@/lib/campaigns";
import { only, type Field } from "@/lib/fields";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { count, day, rupees } from "@/lib/format";
import { sum } from "@/lib/metrics";
import { profileOf } from "@/lib/profile";
import { Badge, Empty, Facts, Figures, PageHead, Panel, statusTone, Tabs, tone } from "@/components/bits";
import { ActButton, DialogButton, Switch } from "@/components/ui";
import { SmartForm } from "@/components/form";
import { SendMessage } from "@/components/admin-client";
import { Avatar, Verified } from "@/components/avatar";
import { LoginBox } from "@/components/login-box";
import { PaymentTable } from "@/components/lists";
import { CampaignsOf, History, RequestsOf } from "@/components/office-parts";
import { ProfileView } from "@/components/profile-view";

export const metadata = { title: "Influencer" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await requirePerm("influencers.view"),
    id = Number((await params).id),
    tab = (await searchParams).tab ?? "overview";
  const [r] = Number.isInteger(id) ? await db.select().from(t.influencers).where(eq(t.influencers.id, id)) : [];
  if (!r || r.deletedAt) notFound();
  const m = await getMasters(),
    s = await getSettings(),
    edit = can(me, "influencers.edit"),
    money = can(me, "money.view") && s.modules.deals,
    seeDeals = can(me, "deals.view") && s.modules.deals;
  const templates = s.modules.templates
    ? await db.select().from(t.templates).where(eq(t.templates.audience, "influencer")).orderBy(asc(t.templates.sort))
    : [];
  const dealIds =
    seeDeals || money
      ? (await db.selectDistinct({ id: t.dealItems.dealId }).from(t.dealItems).where(eq(t.dealItems.influencerId, id))).map((x) => x.id)
      : [];
  const deals = dealIds.length ? await loadDeals(inArray(t.deals.id, dealIds)) : [],
    mine = deals.filter((d) => d.live).flatMap((d) => d.people.filter((p) => p.influencerId === id));
  const link = `/admin/influencers/${id}`,
    first = r.name.split(" ")[0],
    off = r.status === "inactive";
  const left = sum(
      mine.filter((p) => p.state !== "cancelled"),
      (p) => Math.max(p.balance, 0),
    ),
    late = sum(
      mine.filter((p) => p.state === "overdue"),
      (p) => p.balance,
    );
  return (
    <>
      <PageHead
        back={{ href: "/admin/influencers", label: "Influencers" }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={r.name} photo={r.photo} size={52} eager />
            <span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {r.name}
                {r.verifiedAt && <Verified size={20} />}
                <Badge color={statusTone(r.status)}>
                  {r.status === "active" ? "Active" : r.status === "pending" ? "Waiting for approval" : "Inactive"}
                </Badge>
              </span>
              <span className="block text-[0.9375rem] font-normal tracking-normal text-soft">
                {[m.names(r.nicheIds).join(", "), m.name(r.cityId)].filter(Boolean).join(" in ")}
              </span>
            </span>
          </span>
        }
      >
        {edit && r.status !== "active" && (
          <ActButton className="btn btn-main" action={setInfluencer.bind(null, id, { status: "active" })}>
            {off ? "Activate" : "Approve"}
          </ActButton>
        )}
        {s.modules.requests && can(me, "requests.manage") && (
          <Link href={`/admin/messages?influencer=${id}`} className="btn btn-line">
            Message
          </Link>
        )}
        <SendMessage
          phone={r.whatsapp || r.phone}
          templates={templates.filter((x) => x.active)}
          words={{ name: r.name, business: s.brand.name, link: "/creator" }}
        />
        {edit && r.status === "active" && (
          <ActButton
            className="btn btn-line"
            title={`Deactivate ${r.name}?`}
            confirm={`${first} can no longer sign in and brands no longer see the profile. Campaigns, payments and history stay. You can activate again at any time.`}
            confirmLabel="Deactivate"
            action={setInfluencer.bind(null, id, { status: "inactive" })}
          >
            Deactivate
          </ActButton>
        )}
        {can(me, "influencers.delete") && (
          <ActButton
            className="btn btn-text text-bad"
            title={`Delete ${r.name}?`}
            confirm="They move to the bin, brands no longer see them and they can no longer sign in. Past campaigns and payments stay. You can restore them from the bin."
            confirmLabel="Move to the bin"
            action={removeInfluencer.bind(null, id)}
          >
            Delete
          </ActButton>
        )}
      </PageHead>
      <Tabs
        now={tab}
        items={[
          { key: "overview", label: "Overview", href: link },
          { key: "profile", label: "Profile page", href: `${link}?tab=profile` },
          ...(edit ? [{ key: "edit", label: "Edit details", href: `${link}?tab=edit` }] : []),
          { key: "social", label: "Social media and prices", href: `${link}?tab=social` },
          { key: "work", label: "Past work", href: `${link}?tab=work` },
          ...(money ? [{ key: "payments", label: "Payments", href: `${link}?tab=payments` }] : []),
          ...(can(me, "users.manage") ? [{ key: "login", label: "Login", href: `${link}?tab=login` }] : []),
        ]}
      />
      {tab === "overview" && (
        <>
          {money && (
            <Figures
              className="mb-4"
              items={[
                {
                  label: "Total earned",
                  value: rupees(sum(mine, (p) => p.due)),
                  note: `${deals.filter((d) => d.live).length} confirmed campaigns`,
                },
                { label: "Paid so far", value: rupees(sum(mine, (p) => p.paid)) },
                { label: "Still to pay", value: rupees(left) },
                { label: "Overdue", value: rupees(late), bad: late > 0 },
              ]}
            />
          )}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
            <div className="space-y-4">
              {seeDeals && <CampaignsOf deals={deals} influencerId={id} money={money} />}
              {s.modules.requests && can(me, "requests.manage") && <RequestsOf influencerId={id} />}
            </div>
            <div className="space-y-4">
              <Panel title="Contact" note="Brands never see this.">
                <Facts
                  items={[
                    ["Phone", r.phone],
                    ["WhatsApp", r.whatsapp],
                    ["Email", r.email],
                    ["Notes", r.notes && <span className="whitespace-pre-line">{r.notes}</span>],
                  ]}
                />
                {!r.phone && !r.email && <p className="text-soft">Nothing saved yet.</p>}
              </Panel>
              {edit && (
                <Panel title="Where they show">
                  <div className="space-y-3">
                    <label className="flex items-center gap-3">
                      <Switch
                        on={r.visible}
                        label="Visible to brands"
                        action={async (v) => {
                          "use server";
                          return setInfluencer(id, { visible: v });
                        }}
                      />
                      Visible to brands and on the website
                    </label>
                    <label className="flex items-center gap-3">
                      <Switch
                        on={r.featured}
                        label="Feature on the home page"
                        action={async (v) => {
                          "use server";
                          return setInfluencer(id, { featured: v });
                        }}
                      />
                      Feature on the home page
                    </label>
                    <label className="flex items-center gap-3">
                      <Switch
                        on={!!r.verifiedAt}
                        label="Verified by the office"
                        action={async (v) => {
                          "use server";
                          return setInfluencer(id, { verified: v });
                        }}
                      />
                      Verified: you checked that the accounts are theirs
                    </label>
                  </div>
                </Panel>
              )}
              <History entity="influencer" id={id} money={money} />
            </div>
          </div>
        </>
      )}
      {tab === "profile" && (
        <ProfileView
          viewer="office"
          p={(await profileOf(id, "office"))!}
          actions={
            r.visible && r.status === "active" && s.modules.website ? (
              <Link href={`/influencers/${r.slug}`} target="_blank" className="btn btn-line btn-small">
                See what brands see
              </Link>
            ) : undefined
          }
        />
      )}
      {tab === "edit" && edit && <EditTab r={r} />}
      {tab === "social" && <SocialTab id={id} edit={edit} money={can(me, "money.view")} />}
      {tab === "work" && <WorkTab id={id} edit={edit} />}
      {tab === "payments" && money && (
        <Panel flush title={`Payments to ${r.name}`} note="Recorded after the money was sent outside the app.">
          <PaymentTable
            empty="Payments you record on a campaign are listed here."
            rows={deals
              .flatMap((d) =>
                d.records
                  .filter((p) => p.influencerId === id)
                  .map((p) => ({
                    id: p.id,
                    paidOn: p.paidOn,
                    amount: p.amount,
                    title: d.title,
                    href: `/admin/deals/${d.id}#payments`,
                    method: m.name(p.methodId),
                    reference: p.reference,
                    verified: !!p.verifiedAt,
                    removed: p.removedAt ? p.removedBy : undefined,
                  })),
              )
              .sort((a, b) => b.paidOn.localeCompare(a.paidOn))}
          />
        </Panel>
      )}
      {tab === "login" && can(me, "users.manage") && (
        <LoginBox kind="influencerId" id={id} name={r.name} email={r.email} phone={r.whatsapp || r.phone} active={r.status === "active"} />
      )}
    </>
  );
}
async function EditTab({ r }: { r: typeof t.influencers.$inferSelect }) {
  const f = await influencerFields(r);
  return (
    <div className="panel max-w-3xl p-5 md:p-6">
      <SmartForm sticky fields={f} initial={only(f, { ...r, ...spreadCustom(r.custom) })} action={saveInfluencer.bind(null, r.id)} />
    </div>
  );
}
async function SocialTab({ id, edit, money }: { id: number; edit: boolean; money: boolean }) {
  const m = await getMasters(),
    pf = await profileFields();
  const [socials, rates] = await Promise.all([
    db.select().from(t.profiles).where(eq(t.profiles.influencerId, id)).orderBy(asc(t.profiles.id)),
    money ? db.select().from(t.rates).where(eq(t.rates.influencerId, id)).orderBy(asc(t.rates.id)) : [],
  ]);
  const usual = rates.filter((x) => x.side === "brand"),
    asks = rates.filter((x) => x.side === "own");
  const rf: Field[] = [
    {
      name: "workTypeId",
      label: "Work type",
      type: "select",
      options: m.options(
        "work_type",
        rates.map((x) => x.workTypeId),
      ),
      required: true,
    },
    { name: "amount", label: "Usual price", type: "money", required: true, hint: "What a brand normally pays." },
    { name: "note", label: "Note", type: "text", max: 150, wide: true },
  ];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel
        flush
        title="Social media"
        action={
          edit && (
            <DialogButton label="Add account" title="Add a social account" className="btn btn-line btn-small">
              <SmartForm fields={pf} initial={{ visible: true }} submit="Add account" action={saveProfile.bind(null, id, null)} />
            </DialogButton>
          )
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
                  {count(x.followers)} followers{x.avgViews ? `, ${count(x.avgViews)} average views` : ""}
                  {x.engagement ? `, ${Math.round(x.engagement * 10) / 10}% engagement` : ""}
                  {x.visible ? "" : ", hidden from brands"}. Updated {day(x.updatedAt.toISOString().slice(0, 10))}
                </p>
              </div>
              {edit && (
                <div className="flex">
                  <DialogButton label="Change" title="Change social account" className="btn btn-text btn-small">
                    <SmartForm fields={pf} initial={x} action={saveProfile.bind(null, id, x.id)} />
                  </DialogButton>
                  <ActButton
                    className="btn btn-text btn-small text-bad"
                    title="Delete this account?"
                    confirm="This removes the account and its numbers."
                    action={removeProfile.bind(null, x.id)}
                  >
                    Delete
                  </ActButton>
                </div>
              )}
            </li>
          ))}
          {!socials.length && (
            <li>
              <Empty title="No accounts yet">Add Instagram or YouTube with the follower count.</Empty>
            </li>
          )}
        </ul>
      </Panel>
      {money && (
        <div className="space-y-4">
          <Panel
            flush
            title="Usual prices"
            note="What a brand pays. Only your team sees this."
            action={
              edit && (
                <DialogButton label="Add price" title="Add a price" className="btn btn-line btn-small">
                  <SmartForm fields={rf} submit="Add price" action={saveRate.bind(null, id, null)} />
                </DialogButton>
              )
            }
          >
            <ul className="rows">
              {usual.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 md:px-5">
                  <div>
                    <p className="font-medium">{m.name(x.workTypeId)}</p>
                    {x.note && <p className="text-[0.875rem] text-soft">{x.note}</p>}
                  </div>
                  <div className="flex items-center">
                    <span className="num mr-2 font-semibold">{rupees(x.amount)}</span>
                    {edit && (
                      <>
                        <DialogButton label="Change" title="Change price" className="btn btn-text btn-small">
                          <SmartForm fields={rf} initial={x} action={saveRate.bind(null, id, x.id)} />
                        </DialogButton>
                        <ActButton
                          className="btn btn-text btn-small text-bad"
                          title="Delete this price?"
                          confirm="This removes the saved price."
                          action={removeRate.bind(null, x.id)}
                        >
                          Delete
                        </ActButton>
                      </>
                    )}
                  </div>
                </li>
              ))}
              {!usual.length && <li className="px-4 py-5 text-soft md:px-5">No prices yet.</li>}
            </ul>
          </Panel>
          <Panel title="What they ask for" note="They change this in their own login.">
            {asks.length ? (
              <Facts
                items={asks.map((x) => [
                  m.name(x.workTypeId),
                  <span key={x.id} className="num">
                    {rupees(x.amount)}
                    {x.note && <span className="font-normal text-soft">, {x.note}</span>}
                  </span>,
                ])}
              />
            ) : (
              <p className="text-soft">Nothing yet.</p>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
async function WorkTab({ id, edit }: { id: number; edit: boolean }) {
  const m = await getMasters(),
    wf = await workFields(),
    works = await db.select().from(t.works).where(eq(t.works.influencerId, id)).orderBy(asc(t.works.approved), asc(t.works.id));
  return (
    <Panel
      flush
      title="Past work"
      action={
        edit && (
          <DialogButton wide label="Add work" title="Add past work" className="btn btn-line btn-small">
            <SmartForm fields={wf} initial={{ visible: true }} submit="Add work" action={saveWork.bind(null, id, null)} />
          </DialogButton>
        )
      }
    >
      <ul className="rows">
        {works.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5">
            {x.image && <img src={x.image} alt="" className="h-14 w-[4.5rem] rounded-md object-cover" />}
            <div className="min-w-48 flex-1">
              <p className="font-medium">
                {x.url ? (
                  <a className="open" href={x.url} target="_blank" rel="noopener noreferrer">
                    {x.title}
                  </a>
                ) : (
                  x.title
                )}
              </p>
              <p className="text-[0.875rem] text-soft">
                {[x.brandName && `For ${x.brandName}`, m.name(x.platformId), x.views ? `${count(x.views)} views` : "", day(x.postedOn)]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            {!x.approved ? (
              edit ? (
                <ActButton className="btn btn-main btn-small" action={setWork.bind(null, x.id, { approved: true })}>
                  Approve
                </ActButton>
              ) : (
                <Badge color={tone.warn}>To check</Badge>
              )
            ) : (
              edit && (
                <Switch
                  on={x.visible}
                  label={`Show ${x.title} to brands`}
                  action={async (v) => {
                    "use server";
                    return setWork(x.id, { visible: v });
                  }}
                />
              )
            )}
            {edit && (
              <div className="flex">
                <DialogButton wide label="Change" title="Change work" className="btn btn-text btn-small">
                  <SmartForm fields={wf} initial={x} action={saveWork.bind(null, id, x.id)} />
                </DialogButton>
                <ActButton
                  className="btn btn-text btn-small text-bad"
                  title="Delete this work?"
                  confirm="This removes it from the profile."
                  action={removeWork.bind(null, x.id)}
                >
                  Delete
                </ActButton>
              </div>
            )}
          </li>
        ))}
        {!works.length && (
          <li>
            <Empty title="No past work yet">Good work with numbers is what convinces a brand. Add two or three to start.</Empty>
          </li>
        )}
      </ul>
    </Panel>
  );
}
