import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import { removeBrand, saveBrand, setBrand } from "@/actions/people";
import { brandFields } from "@/lib/forms";
import { getMasters, spreadCustom } from "@/lib/masters";
import { loadDeals } from "@/lib/campaigns";
import { only } from "@/lib/fields";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { day, rupees } from "@/lib/format";
import { sum } from "@/lib/metrics";
import { Badge, Facts, Figures, PageHead, Panel, statusTone, Tabs, tone } from "@/components/bits";
import { ActButton, Switch } from "@/components/ui";
import { SmartForm } from "@/components/form";
import { SendMessage } from "@/components/admin-client";
import { LoginBox } from "@/components/login-box";
import { PaymentTable } from "@/components/lists";
import { CampaignsOf, History, RequestsOf } from "@/components/office-parts";
import { Logo } from "@/components/avatar";
export const metadata = { title: "Brand" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await requirePerm("brands.view"),
    id = Number((await params).id),
    s = await getSettings(),
    m = await getMasters();
  const [r] = Number.isInteger(id) ? await db.select().from(t.brands).where(eq(t.brands.id, id)) : [];
  if (!r || r.deletedAt) notFound();
  const seeDeals = can(me, "deals.view") && s.modules.deals,
    tab = (await searchParams).tab ?? "overview",
    edit = can(me, "brands.edit"),
    money = can(me, "money.view") && s.modules.deals,
    link = `/admin/brands/${id}`;
  const bf = await brandFields(r),
    deals = seeDeals || money ? await loadDeals(eq(t.deals.brandId, id)) : [],
    live = deals.filter((d) => d.live),
    late = sum(
      live.filter((d) => d.brandState === "overdue"),
      (d) => d.totals.toCollect,
    );
  const templates = s.modules.templates
    ? await db
        .select()
        .from(t.templates)
        .where(and(eq(t.templates.audience, "brand"), eq(t.templates.active, true)))
        .orderBy(asc(t.templates.sort))
    : [];
  return (
    <>
      <PageHead
        back={{ href: "/admin/brands", label: "Brands" }}
        title={
          <span className="flex items-center gap-3">
            <Logo name={r.name} logo={r.logo} size={52} />
            <span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {r.name}
                <Badge color={statusTone(r.status)}>
                  {r.status === "active" ? "Active" : r.status === "pending" ? "Waiting for approval" : "Inactive"}
                </Badge>
                {r.hidden && <Badge color={tone.calm}>Hidden</Badge>}
              </span>
              <span className="block text-[0.9375rem] font-normal tracking-normal text-soft">
                {[m.name(r.industryId), m.name(r.cityId)].filter(Boolean).join(" in ")}
              </span>
            </span>
          </span>
        }
      >
        {edit && r.status !== "active" && (
          <ActButton className="btn btn-main" action={setBrand.bind(null, id, { status: "active" })}>
            {r.status === "pending" ? "Approve" : "Activate"}
          </ActButton>
        )}
        {seeDeals && can(me, "deals.edit") && r.status === "active" && (
          <Link href={`/admin/deals/new?brand=${id}`} className="btn btn-main">
            New campaign
          </Link>
        )}
        {s.modules.requests && can(me, "requests.manage") && (
          <Link href={`/admin/messages?brand=${id}`} className="btn btn-line">
            Message
          </Link>
        )}
        <SendMessage
          phone={r.whatsapp || r.phone}
          templates={templates}
          words={{ name: r.contactName || r.name, business: s.brand.name, link: "/partner" }}
        />
        {edit && (
          <ActButton className="btn btn-line" action={setBrand.bind(null, id, { hidden: !r.hidden })}>
            {r.hidden ? "Unhide" : "Hide"}
          </ActButton>
        )}
        {edit && r.status === "active" && (
          <ActButton
            className="btn btn-line"
            title={`Deactivate ${r.name}?`}
            confirm="The brand can no longer sign in. Campaigns, payments and history stay. You can activate it again at any time."
            confirmLabel="Deactivate"
            action={setBrand.bind(null, id, { status: "inactive" })}
          >
            Deactivate
          </ActButton>
        )}
        {can(me, "brands.delete") && (
          <ActButton
            className="btn btn-text text-bad"
            title={`Delete ${r.name}?`}
            confirm="The brand moves to the bin and can no longer sign in. Past campaigns and payments stay. You can restore it from the bin."
            confirmLabel="Move to the bin"
            action={removeBrand.bind(null, id)}
          >
            Delete
          </ActButton>
        )}
      </PageHead>
      <Tabs
        now={tab}
        items={[
          { key: "overview", label: "Overview", href: link },
          ...(edit ? [{ key: "edit", label: "Edit details", href: `${link}?tab=edit` }] : []),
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
                { label: "Value of campaigns", value: rupees(sum(live, (d) => d.totals.total)), note: `${live.length} confirmed` },
                { label: "Received", value: rupees(sum(live, (d) => d.totals.received)) },
                {
                  label: "Still to collect",
                  value: rupees(sum(live, (d) => Math.max(d.totals.toCollect, 0))),
                  note: late ? <span className="font-medium text-bad">{rupees(late)} is late</span> : "Nothing is late",
                },
                { label: "Your commission", value: rupees(sum(live, (d) => d.totals.commission)) },
              ]}
            />
          )}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
            <div className="space-y-4">
              {seeDeals && <CampaignsOf deals={deals} money={money} />}
              {s.modules.requests && can(me, "requests.manage") && <RequestsOf brandId={id} />}
            </div>
            <div className="space-y-4">
              <Panel title="Contact" note="Influencers never see this.">
                <Facts
                  items={[
                    ["Person", r.contactName],
                    ["Phone", r.phone],
                    ["WhatsApp", r.whatsapp],
                    ["Email", r.email],
                    [
                      "Website",
                      r.website && (
                        <a className="link" href={r.website} target="_blank" rel="noopener noreferrer">
                          Open
                        </a>
                      ),
                    ],
                    ["Address", r.address && <span className="whitespace-pre-line">{r.address}</span>],
                    ["Next follow-up", day(r.nextFollowUp)],
                    ["Notes", r.notes && <span className="whitespace-pre-line">{r.notes}</span>],
                  ]}
                />
                {!r.contactName && !r.phone && !r.email && <p className="text-soft">Nothing saved yet.</p>}
              </Panel>
              {edit && (
                <Panel title="Website">
                  <label className="flex items-center gap-3">
                    <Switch
                      on={r.visible}
                      label="Show on the website"
                      action={async (v) => {
                        "use server";
                        return setBrand(id, { visible: v });
                      }}
                    />
                    Show under &ldquo;Brands we have worked with&rdquo;
                  </label>
                </Panel>
              )}
              <History entity="brand" id={id} money={money} />
            </div>
          </div>
        </>
      )}
      {tab === "edit" && edit && (
        <div className="panel max-w-3xl p-5 md:p-6">
          <SmartForm sticky fields={bf} initial={only(bf, { ...r, ...spreadCustom(r.custom) })} action={saveBrand.bind(null, id)} />
        </div>
      )}
      {tab === "payments" && money && (
        <Panel flush title={`Payments from ${r.name}`} note="Recorded after the money arrived outside the app.">
          <PaymentTable
            kind
            empty="Payments you record on a campaign are listed here."
            rows={deals
              .flatMap((d) =>
                d.records
                  .filter((p) => p.direction !== "out")
                  .map((p) => ({
                    id: p.id,
                    paidOn: p.paidOn,
                    amount: p.amount,
                    title: d.title,
                    href: `/admin/deals/${d.id}#payments`,
                    kind: p.direction === "in" ? "Received" : "Returned",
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
        <LoginBox
          kind="brandId"
          id={id}
          name={r.contactName || r.name}
          email={r.email}
          phone={r.whatsapp || r.phone}
          active={r.status === "active"}
        />
      )}
    </>
  );
}
