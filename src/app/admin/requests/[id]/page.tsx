import Link from "next/link";
import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, schema as t } from "@/db";
import {
  answerFor,
  approveRequest,
  askBrand,
  rejectRequest,
  removeRequest,
  reopenRequest,
  requestToBrand,
  requestToCampaign,
  saveRemark,
} from "@/actions/requests";
import { SendMessage } from "@/components/admin-client";
import { Avatar, Logo } from "@/components/avatar";
import { Badge, Facts, PageHead, Panel, Steps } from "@/components/bits";
import { SmartForm } from "@/components/form";
import { ActButton, DialogButton } from "@/components/ui";
import { getMasters } from "@/lib/masters";
import { loadDeals } from "@/lib/campaigns";
import type { Field } from "@/lib/fields";
import { campaignNo, canStep, requestNo } from "@/lib/flow";
import { day, plural, rupees, when, dayOf } from "@/lib/format";
import { stateOf } from "@/lib/metrics";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Request" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("requests.manage"),
    id = Number((await params).id),
    s = await getSettings(),
    m = await getMasters();
  if (!s.modules.requests) redirect("/admin");
  const [r] = Number.isInteger(id) ? await db.select().from(t.requests).where(eq(t.requests.id, id)) : [];
  if (!r) notFound();
  const money = can(me, "money.view"),
    [brand] = r.brandId ? await db.select().from(t.brands).where(eq(t.brands.id, r.brandId)) : [];
  const people = await db
    .select({ id: t.influencers.id, name: t.influencers.name, photo: t.influencers.photo, status: t.influencers.status })
    .from(t.influencers)
    .where(isNull(t.influencers.deletedAt))
    .orderBy(asc(t.influencers.name));
  const person = people.find((p) => p.id === r.influencerId);
  const rates = r.influencerId && money ? await db.select().from(t.rates).where(eq(t.rates.influencerId, r.influencerId)) : [],
    rate = (side: string) => rates.find((x) => x.side === side && x.workTypeId === r.workTypeId)?.amount;
  const together = r.groupKey
    ? await db
        .select({ id: t.requests.id, state: t.requests.state, name: t.influencers.name })
        .from(t.requests)
        .leftJoin(t.influencers, eq(t.influencers.id, t.requests.influencerId))
        .where(and(eq(t.requests.groupKey, r.groupKey), ne(t.requests.id, r.id)))
        .orderBy(asc(t.requests.id))
    : [];
  const history = (
    await db
      .select()
      .from(t.activity)
      .where(and(eq(t.activity.entity, "request"), eq(t.activity.entityId, id)))
      .orderBy(desc(t.activity.id))
      .limit(40)
  ).filter((h) => money || !h.summary.includes("₹"));
  const campaigns =
    r.state === "accepted" && r.brandId && can(me, "deals.edit")
      ? (await loadDeals(eq(t.deals.brandId, r.brandId))).filter((d) => d.stage.kind !== "lost" && d.stage.kind !== "done")
      : [];
  const templates = s.modules.templates
    ? await db
        .select()
        .from(t.templates)
        .where(and(eq(t.templates.audience, "brand"), eq(t.templates.active, true)))
        .orderBy(asc(t.templates.sort))
    : [];
  const now = stateOf(m, r.state),
    price = r.brandPrice ?? r.budget ?? rate("brand") ?? null,
    offer = r.offerAmount ?? (price ? Math.round((price * (100 - s.money.commissionPercent)) / 100) : null);
  const form: Field[] = [
    {
      name: "influencerId",
      label: "Influencer",
      type: "select",
      required: true,
      options: people.filter((p) => p.status === "active" || p.id === r.influencerId).map((p) => ({ value: p.id, label: p.name })),
    },
    { name: "title", label: "Campaign name", type: "text", required: true, max: 120 },
    { name: "workTypeId", label: "Type of work", type: "select", required: true, options: m.options("work_type", [r.workTypeId]) },
    { name: "quantity", label: "How many", type: "number", required: true, min: 1 },
    { name: "neededBy", label: "Post by", type: "date", wide: true },
    {
      name: "brief",
      label: "What the influencer reads",
      type: "textarea",
      required: true,
      max: 3000,
      hint: "Leave out phone numbers, emails and the brand's price. The influencer sees the brand name, this text and their own amount.",
    },
    ...(money
      ? ([
          { name: "brandPrice", label: "Brand pays", type: "money", required: true },
          {
            name: "offerAmount",
            label: "Influencer gets",
            type: "money",
            required: true,
            hint: `The rest is your commission. Usual: ${s.money.commissionPercent}%.`,
          },
        ] as Field[])
      : []),
  ];
  const Approve = ({ label, main }: { label: string; main?: boolean }) => (
    <DialogButton key={label} wide className={`btn ${main ? "btn-main" : "btn-line"}`} label={label} title={label}>
      <SmartForm
        fields={form}
        initial={{
          influencerId: r.influencerId,
          title: r.title || `${r.company} campaign`,
          workTypeId: r.workTypeId,
          quantity: r.quantity,
          neededBy: r.neededBy,
          brief: r.brief || r.message,
          brandPrice: price,
          offerAmount: offer,
        }}
        submit={main ? "Approve and send" : "Save and send again"}
        action={approveRequest.bind(null, id)}
      />
    </DialogButton>
  );
  const Reject = ({ label = "Reject" }: { label?: string }) => (
    <DialogButton className="btn btn-line text-bad" label={label} title={`${label} ${requestNo(id)}`}>
      <SmartForm
        submit={label}
        fields={[{ name: "reason", label: "Reason", type: "textarea", required: true, max: 500, hint: "The brand reads this." }]}
        action={rejectRequest.bind(null, id)}
      />
    </DialogButton>
  );
  const reviewed = r.reviewedAt ? `${r.reviewedBy}, ${when(r.reviewedAt)}` : "";
  const past = (k: string[]) => k.includes(r.state);
  return (
    <>
      <PageHead
        back={{ href: "/admin/requests", label: "Requests" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {r.title || `Request from ${r.company}`}
            <Badge color={now.color}>{now.name}</Badge>
          </span>
        }
        note={
          <>
            <span className="num">{requestNo(id)}</span>, received {when(r.createdAt)} from the {r.source}
          </>
        }
      >
        {past(["new", "info"]) &&
          (r.brandId ? (
            <Approve main label="Approve and send to influencer" />
          ) : can(me, "brands.edit") ? (
            <ActButton className="btn btn-main" action={requestToBrand.bind(null, id)}>
              Save {r.company} as a brand
            </ActButton>
          ) : null)}
        {past(["new", "info"]) && (
          <DialogButton key="ask" className="btn btn-line" label="Ask the brand" title="Ask the brand a question">
            <SmartForm
              submit="Send question"
              fields={[{ name: "question", label: "Your question", type: "textarea", required: true, max: 1000 }]}
              action={askBrand.bind(null, id)}
            />
          </DialogButton>
        )}
        {r.state === "approved" && (
          <>
            <DialogButton
              key="answer"
              className="btn btn-main"
              label="Record their answer"
              title={`What did ${person?.name ?? "the influencer"} say?`}
            >
              <p className="mb-5">Use this when they answered on the phone. Otherwise wait: they can answer in their own login.</p>
              <div className="flex flex-wrap gap-2">
                <ActButton
                  className="btn btn-main"
                  action={async () => {
                    "use server";
                    return answerFor(id, true);
                  }}
                >
                  They said yes
                </ActButton>
                <ActButton
                  className="btn btn-line"
                  action={async () => {
                    "use server";
                    return answerFor(id, false);
                  }}
                >
                  They said no
                </ActButton>
              </div>
            </DialogButton>
            <Approve label="Change what was sent" />
          </>
        )}
        {r.state === "accepted" && can(me, "deals.edit") && (
          <>
            {campaigns.length ? (
              <DialogButton key="start" className="btn btn-main" label="Start the campaign" title="Start the campaign">
                <SmartForm
                  submit="Continue"
                  fields={[
                    {
                      name: "dealId",
                      label: "Where should it go?",
                      type: "select",
                      wide: true,
                      options: campaigns.map((d) => ({ value: d.id, label: `Add to ${d.title}` })),
                      hint: "Leave it on None to make a new campaign.",
                    },
                  ]}
                  action={async (v) => {
                    "use server";
                    return requestToCampaign(id, v.dealId ? Number(v.dealId) : null);
                  }}
                />
              </DialogButton>
            ) : (
              <ActButton className="btn btn-main" action={requestToCampaign.bind(null, id, null)}>
                Start the campaign
              </ActButton>
            )}
          </>
        )}
        {canStep("reopen", r.state) && (
          <ActButton className="btn btn-main" action={reopenRequest.bind(null, id)}>
            {r.state === "declined" ? "Suggest someone else" : "Open again"}
          </ActButton>
        )}
        {r.dealId && can(me, "deals.view") && (
          <Link href={`/admin/deals/${r.dealId}`} className="btn btn-main">
            Open the campaign
          </Link>
        )}
        <SendMessage
          phone={brand?.whatsapp || r.phone}
          templates={templates}
          words={{
            name: r.name,
            business: s.brand.name,
            link: `/partner/requests/${id}`,
            deal: r.title,
            amount: money && price ? rupees(price) : "",
            due_date: day(r.neededBy),
          }}
        />
        {canStep("reject", r.state) && <Reject label={past(["new", "info"]) ? "Reject" : "Stop this request"} />}
        {past(["new", "rejected", "withdrawn", "declined"]) && !past(["new"]) && (
          <ActButton
            className="btn btn-text text-bad"
            title={`Delete ${requestNo(id)}?`}
            confirm="The request and its answers are deleted for good."
            action={removeRequest.bind(null, id)}
          >
            Delete
          </ActButton>
        )}
      </PageHead>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="space-y-4">
          {!r.brandId && past(["new", "info"]) && (
            <p className="note">
              {r.company} is not saved as a brand yet. Save it first, so the campaign and the payments have somewhere to go.
            </p>
          )}
          <Panel title="What the brand asked">
            <div className="mb-4 flex items-center gap-3">
              <Logo name={r.company} logo={brand?.logo} size={40} />
              <div className="min-w-0">
                <p className="font-semibold">
                  {brand ? (
                    <Link className="open" href={`/admin/brands/${brand.id}`}>
                      {brand.name}
                    </Link>
                  ) : (
                    r.company
                  )}
                </p>
                <p className="break-words text-[0.875rem] text-soft">{[r.name, r.phone, r.email].filter(Boolean).join(", ")}</p>
              </div>
            </div>
            <p className="whitespace-pre-line">{r.message}</p>
            <div className="mt-4 border-t border-line pt-4">
              <Facts
                wide
                items={[
                  ["Work", [r.quantity > 1 && `${r.quantity} ×`, m.name(r.workTypeId)].filter(Boolean).join(" ")],
                  ["Their budget", money && r.budget ? rupees(r.budget) : ""],
                  ["Needed by", day(r.neededBy)],
                ]}
              />
            </div>
            {r.question && (
              <div className="mt-4 space-y-2 border-t border-line pt-4">
                <p>
                  <span className="text-soft">You asked: </span>
                  {r.question}
                </p>
                <p>
                  <span className="text-soft">{r.company} answered: </span>
                  {r.reply || "Nothing yet"}
                </p>
              </div>
            )}
          </Panel>
          <Panel title={r.offerAmount !== null ? "What the influencer was sent" : "Influencer"}>
            {person ? (
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={person.name} photo={person.photo} size={40} />
                <div className="flex-1">
                  <Link className="open" href={`/admin/influencers/${person.id}`}>
                    {person.name}
                  </Link>
                  {money && (
                    <p className="text-[0.875rem] text-soft">
                      {[rate("brand") && `Usual price ${rupees(rate("brand")!)}`, rate("own") && `asks for ${rupees(rate("own")!)}`]
                        .filter(Boolean)
                        .join(", ") || "No saved price for this work"}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-soft">The brand did not pick anyone. Choose the influencer when you approve.</p>
            )}
            {r.offerAmount !== null && (
              <>
                <p className="mt-4 whitespace-pre-line">{r.brief}</p>
                <div className="mt-4 border-t border-line pt-4">
                  <Facts
                    wide
                    items={[
                      ["Post by", day(r.neededBy)],
                      ...(money
                        ? ([
                            ["Brand pays", rupees(r.brandPrice ?? 0)],
                            ["Influencer gets", rupees(r.offerAmount)],
                            ["Your commission", rupees((r.brandPrice ?? 0) - r.offerAmount)],
                          ] as [string, string][])
                        : []),
                      ["Their answer", r.answeredAt ? r.answerNote || (r.state === "declined" ? "No" : "Yes") : ""],
                    ]}
                  />
                </div>
              </>
            )}
          </Panel>
          {together.length > 0 && (
            <Panel
              flush
              title="Sent together with"
              note={`${r.company} asked for ${plural(together.length + 1, "influencer")} at once. Each one is decided on its own.`}
            >
              <ul className="rows">
                {together.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                    <Link href={`/admin/requests/${x.id}`} className="open">
                      {x.name ?? requestNo(x.id)}
                    </Link>
                    <Badge color={stateOf(m, x.state).color}>{stateOf(m, x.state).name}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel title="Progress">
            <Steps
              items={[
                { title: "Brand sent the request", at: day(dayOf(r.createdAt)), state: "done" },
                past(["rejected", "withdrawn"])
                  ? { title: r.state === "rejected" ? "You rejected it" : "The brand took it back", note: r.reason, state: "stopped" }
                  : {
                      title: past(["new", "info"]) ? "Your decision" : "You approved it",
                      note: past(["info"]) ? "Waiting for the brand to answer your question" : reviewed,
                      state: past(["new", "info"]) ? "now" : "done",
                    },
                ...(past(["rejected", "withdrawn"])
                  ? []
                  : [
                      {
                        title:
                          r.state === "declined"
                            ? `${person?.name} said no`
                            : past(["accepted", "campaign"])
                              ? `${person?.name} said yes`
                              : "Influencer answers",
                        note: r.answerNote,
                        state:
                          r.state === "declined"
                            ? "stopped"
                            : past(["accepted", "campaign"])
                              ? "done"
                              : r.state === "approved"
                                ? "now"
                                : "later",
                      } as const,
                      {
                        title: r.dealId ? (
                          <Link className="link" href={`/admin/deals/${r.dealId}`}>
                            Campaign {campaignNo(r.dealId)}
                          </Link>
                        ) : (
                          "Campaign starts"
                        ),
                        state: r.state === "campaign" ? "done" : r.state === "accepted" ? "now" : "later",
                      } as const,
                    ]),
              ]}
            />
          </Panel>
          <Panel title="Office remarks" note="Only your team sees this.">
            <SmartForm
              key={r.notes}
              submit="Save remarks"
              fields={[{ name: "notes", label: "Remarks", type: "textarea", max: 3000 }]}
              initial={{ notes: r.notes }}
              action={saveRemark.bind(null, id)}
            />
          </Panel>
          <Panel flush title="History">
            <ul className="rows">
              {history.map((h) => (
                <li key={h.id} className="px-4 py-2.5 md:px-5">
                  {h.summary}
                  <span className="block text-[0.875rem] text-soft">
                    {h.userName}, {when(h.createdAt)}
                  </span>
                </li>
              ))}
              {!history.length && <li className="px-4 py-5 text-soft md:px-5">Every step of this request is written down here.</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
