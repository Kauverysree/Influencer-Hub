import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import {
  addPayment,
  removeDeal,
  removeItem,
  removePayment,
  saveDeal,
  saveItem,
  savePayout,
  savePost,
  setAnswer,
  verifyPayment,
} from "@/actions/deals";
import { dealFields, dealItemFields, paymentFields } from "@/lib/forms";
import { getCustomFields, getMasters, spreadCustom } from "@/lib/masters";
import { loadDeals, type Deal } from "@/lib/campaigns";
import { can, requirePerm } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { ANSWERS, PAY_STATE, POST_STATUS } from "@/lib/config";
import { PAYOUT_STEPS } from "@/db/schema";
import { campaignNo, paymentNo, requestNo } from "@/lib/flow";
import { day, rupees, today } from "@/lib/format";
import { Badge, BrandPayBadge, Empty, Facts, Figures, PageHead, Panel, PayBadge, answerTone, postTone } from "@/components/bits";
import { ActButton, DialogButton } from "@/components/ui";
import { SmartForm } from "@/components/form";
import { SendMessage, StageSelect } from "@/components/admin-client";
import { Avatar } from "@/components/avatar";
import { History } from "@/components/office-parts";
import { PaidStatus } from "@/components/lists";
import { only, type Field } from "@/lib/fields";
export const metadata = { title: "Campaign" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("deals.view"),
    id = Number((await params).id),
    [d] = Number.isInteger(id) ? await loadDeals(eq(t.deals.id, id)) : [];
  if (!d) notFound();
  const m = await getMasters(),
    s = await getSettings(),
    edit = can(me, "deals.edit"),
    money = can(me, "money.view"),
    pay = can(me, "money.edit"),
    now = today();
  const T = d.totals,
    lost = d.cancelled,
    templates = s.modules.templates
      ? await db.select().from(t.templates).where(eq(t.templates.active, true)).orderBy(asc(t.templates.sort))
      : [];
  const dealF = await dealFields(d),
    extra = await getCustomFields("deal"),
    itemF = await dealItemFields(
      money,
      d.items.flatMap((i) => [i.influencerId, i.workTypeId]),
    );
  const changeF: Field[] = [
    {
      name: "feedback",
      label: "What should the influencer change?",
      type: "textarea",
      required: true,
      max: 1000,
      hint: "They read this as it is. Leave out phone numbers and emails.",
    },
  ];
  const linkF: Field[] = [{ name: "postUrl", label: "Link to the post", type: "url", required: true, wide: true }];
  return (
    <>
      <PageHead
        back={{ href: "/admin/deals", label: "Campaigns" }}
        title={d.title}
        note={
          <>
            <span className="num">{campaignNo(id)}</span> for{" "}
            <Link href={`/admin/brands/${d.brandId}`} className="link">
              {d.brand.name}
            </Link>
          </>
        }
      >
        {edit ? (
          <StageSelect
            dealId={id}
            stageId={d.stageId}
            stages={m.options("deal_stage", [d.stageId])}
            lost={m.items.filter((x) => x.type === "deal_stage" && x.meta.kind === "lost").map((x) => x.id)}
            warning={
              !d.hasMoney
                ? undefined
                : money
                  ? `The brand has paid ${rupees(T.received)} and influencers were paid ${rupees(T.paidOut)} on this campaign. If any of it goes back to the brand, record that afterwards under Payment tracking.`
                  : "Money is already recorded on this campaign. Tell the person who looks after payments."
            }
          />
        ) : (
          <Badge color={d.stage.color}>{d.stage.name}</Badge>
        )}
        {edit && (
          <DialogButton wide label="Change details" title="Change campaign">
            <SmartForm fields={dealF} initial={only(dealF, { ...d, ...spreadCustom(d.custom) })} action={saveDeal.bind(null, id)} />
          </DialogButton>
        )}
        <SendMessage
          phone={d.brand.whatsapp || d.brand.phone}
          label="WhatsApp the brand"
          templates={templates.filter((x) => x.audience === "brand")}
          words={{
            name: d.brand.contactName || d.brand.name,
            business: s.brand.name,
            deal: d.title,
            amount: money ? rupees(Math.max(T.toCollect, 0)) : "",
            due_date: day(d.paymentDueOn) || "the agreed date",
            link: `/partner/deals/${id}`,
          }}
        />
        {can(me, "deals.delete") && (
          <ActButton
            className="btn btn-text text-bad"
            title={`Delete ${d.title}?`}
            confirm="The campaign moves to the bin and is left out of all totals. You can restore it from the bin."
            confirmLabel="Move to the bin"
            action={removeDeal.bind(null, id)}
          >
            Delete
          </ActButton>
        )}
      </PageHead>
      {money && (
        <Figures
          items={[
            { label: "Brand pays", value: rupees(T.total), note: lost ? "Cancelled, so not counted" : `${rupees(T.received)} received` },
            {
              label: lost ? "Kept from the brand" : "Brand still owes",
              value: rupees(lost ? T.received : Math.max(T.toCollect, 0)),
              note: lost ? (
                "This campaign is cancelled"
              ) : !d.live ? (
                "Counted once the campaign is confirmed"
              ) : d.collectLate ? (
                <span className="font-medium text-bad">Late since {day(d.paymentDueOn)}</span>
              ) : T.toCollect > 0 ? (
                d.paymentDueOn ? (
                  `Due ${day(d.paymentDueOn)}`
                ) : (
                  "No date set"
                )
              ) : (
                "All received"
              ),
            },
            {
              label: lost ? "Paid to influencers" : "Influencers get",
              value: rupees(lost ? T.paidOut : T.influencerTotal),
              note: lost ? undefined : `${rupees(T.paidOut)} paid so far`,
            },
            {
              label: "Your commission",
              value: rupees(lost ? 0 : T.commission),
              note: lost ? "Not counted" : T.total ? `${Math.round((T.commission / T.total) * 1000) / 10}% of the price` : undefined,
            },
          ]}
        />
      )}
      {money && T.toCollect < 0 && !lost && (
        <p role="alert" className="note mt-3">
          The brand has paid {rupees(-T.toCollect)} more than this campaign is worth. Check the amounts, or record what you gave back.
        </p>
      )}

      <Panel
        flush
        className="mt-4"
        title="Influencers and posts"
        action={
          edit && (
            <DialogButton wide label="Add influencer" title="Add an influencer to this campaign" className="btn btn-line btn-small">
              <SmartForm
                fields={itemF}
                preview={money ? "split" : undefined}
                submit="Add to campaign"
                initial={{
                  quantity: 1,
                  commissionType: "percent",
                  commissionPercent: s.money.commissionPercent,
                  commissionFixed: null,
                  dueOn: d.dueOn,
                  workTypeId: m.list("work_type")[0]?.id,
                }}
                action={saveItem.bind(null, id, null)}
              />
            </DialogButton>
          )
        }
      >
        <div className="rows">
          {d.items.map((i) => {
            const late = !!i.dueOn && i.dueOn < now && !["approved", "shared"].includes(i.postStatus) && i.answer === "accepted" && d.live,
              post = { postUrl: i.postUrl, feedback: "" };
            return (
              <article
                key={i.id}
                className="grid gap-x-6 gap-y-3 px-4 py-4 md:px-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(12rem,auto)]"
              >
                <div className="flex gap-3">
                  <Avatar name={i.name} photo={i.photo} size={40} />
                  <div className="min-w-0">
                    <Link href={`/admin/influencers/${i.influencerId}`} className="open">
                      {i.name}
                    </Link>
                    <p>
                      {i.quantity > 1 && `${i.quantity} × `}
                      {i.workType}
                      {i.dueOn && <span className={late ? "font-medium text-bad" : "text-soft"}>, post by {day(i.dueOn)}</span>}
                    </p>
                    {i.details && <p className="mt-1 whitespace-pre-line text-[0.875rem] text-soft">{i.details}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {i.answer === "accepted" ? (
                        <Badge color={postTone(i.postStatus)}>{POST_STATUS[i.postStatus]}</Badge>
                      ) : (
                        <Badge color={answerTone(i.answer)}>{ANSWERS[i.answer]}</Badge>
                      )}
                      {i.requestId && s.modules.requests && can(me, "requests.manage") && (
                        <Link href={`/admin/requests/${i.requestId}`} className="num text-[0.875rem] text-soft hover:underline">
                          {requestNo(i.requestId)}
                        </Link>
                      )}
                      {i.postUrl && (
                        <a href={i.postUrl} target="_blank" rel="noopener noreferrer" className="link text-[0.875rem]">
                          Open the post
                        </a>
                      )}
                    </div>
                    {i.answerNote && (
                      <p className="mt-1.5 text-[0.875rem]">
                        <span className="text-soft">Their note: </span>
                        {i.answerNote}
                      </p>
                    )}
                    {i.brandFeedback && (
                      <p className="mt-1.5 text-[0.875rem]">
                        <span className="text-soft">The brand says: </span>
                        {i.brandFeedback}
                      </p>
                    )}
                    {i.feedback && (
                      <p className="mt-1.5 text-[0.875rem]">
                        <span className="text-soft">You asked for: </span>
                        {i.feedback}
                      </p>
                    )}
                  </div>
                </div>
                {money ? (
                  <dl
                    className={`grid grid-cols-[1fr_auto] content-start gap-x-5 gap-y-0.5 ${i.answer === "declined" ? "line-through opacity-60" : ""}`}
                  >
                    <dt className="text-soft">Brand pays</dt>
                    <dd className="num text-right">{rupees(i.brandAmount)}</dd>
                    <dt className="text-soft">Commission{i.commissionType === "percent" && ` ${i.commissionValue}%`}</dt>
                    <dd className="num text-right">{rupees(i.commissionAmount)}</dd>
                    <dt className="text-soft">Influencer gets</dt>
                    <dd className="num text-right font-semibold">{rupees(i.influencerAmount)}</dd>
                  </dl>
                ) : (
                  <span />
                )}
                {edit && (
                  <div className="flex flex-wrap content-start gap-1.5 lg:max-w-72 lg:justify-end">
                    {i.answer === "draft" && (
                      <ActButton className="btn btn-main btn-small" action={setAnswer.bind(null, id, i.id, "offered")}>
                        Send offer
                      </ActButton>
                    )}
                    {i.answer !== "accepted" && (
                      <ActButton className="btn btn-line btn-small" action={setAnswer.bind(null, id, i.id, "accepted")}>
                        They said yes
                      </ActButton>
                    )}
                    {i.answer === "offered" && (
                      <ActButton className="btn btn-line btn-small" action={setAnswer.bind(null, id, i.id, "declined")}>
                        They said no
                      </ActButton>
                    )}
                    {i.answer === "accepted" && (
                      <>
                        {i.postStatus === "waiting" && (
                          <DialogButton key="link" className="btn btn-line btn-small" label="Add post link" title={`${i.name}'s post`}>
                            <SmartForm
                              fields={linkF}
                              submit="Save link"
                              extra={{ postStatus: "submitted", feedback: "" }}
                              action={savePost.bind(null, id, i.id)}
                            />
                          </DialogButton>
                        )}
                        {i.postStatus === "submitted" && (
                          <ActButton
                            className="btn btn-main btn-small"
                            action={savePost.bind(null, id, i.id, { ...post, postStatus: "shared" })}
                          >
                            Show to the brand
                          </ActButton>
                        )}
                        {["submitted", "shared", "brand_ok", "brand_changes"].includes(i.postStatus) && (
                          <ActButton
                            className={`btn btn-small ${i.postStatus === "brand_ok" ? "btn-main" : "btn-line"}`}
                            action={savePost.bind(null, id, i.id, { ...post, postStatus: "approved" })}
                          >
                            Approve post
                          </ActButton>
                        )}
                        {["submitted", "shared", "brand_ok", "brand_changes"].includes(i.postStatus) && (
                          <DialogButton
                            key="ask"
                            className={`btn btn-small ${i.postStatus === "brand_changes" ? "btn-main" : "btn-line"}`}
                            label={i.postStatus === "brand_changes" ? "Pass on the changes" : "Ask for changes"}
                            title={`Changes for ${i.name}`}
                          >
                            <SmartForm
                              fields={changeF}
                              initial={{ feedback: i.brandFeedback }}
                              submit="Send to the influencer"
                              extra={{ postUrl: i.postUrl, postStatus: "changes" }}
                              action={savePost.bind(null, id, i.id)}
                            />
                          </DialogButton>
                        )}
                        {["approved", "changes"].includes(i.postStatus) && (
                          <ActButton
                            className="btn btn-line btn-small"
                            action={savePost.bind(null, id, i.id, { ...post, postStatus: "submitted" })}
                          >
                            Check again
                          </ActButton>
                        )}
                      </>
                    )}
                    <SendMessage
                      icon
                      label={`WhatsApp ${i.name}`}
                      className="btn btn-line btn-small"
                      phone={i.whatsapp || i.phone}
                      templates={templates.filter((x) => x.audience === "influencer")}
                      words={{
                        name: i.name,
                        business: s.brand.name,
                        deal: d.title,
                        amount: money ? rupees(i.influencerAmount) : "",
                        due_date: day(i.dueOn) || "the agreed date",
                        link: "/creator/deals",
                      }}
                    />
                    <DialogButton key="change" wide className="btn btn-text btn-small" label="Change" title="Change this work">
                      <SmartForm
                        fields={itemF}
                        preview={money ? "split" : undefined}
                        initial={only(itemF, {
                          ...i,
                          commissionPercent: i.commissionType === "percent" ? i.commissionValue : s.money.commissionPercent,
                          commissionFixed: i.commissionType === "fixed" ? i.commissionValue : null,
                        })}
                        action={saveItem.bind(null, id, i.id)}
                      />
                    </DialogButton>
                    <ActButton
                      className="btn btn-text btn-small text-bad"
                      title={`Remove ${i.name}?`}
                      confirm="This work is taken out of the campaign and its totals."
                      confirmLabel="Remove"
                      action={removeItem.bind(null, id, i.id)}
                    >
                      Remove
                    </ActButton>
                  </div>
                )}
              </article>
            );
          })}
          {!d.items.length && (
            <Empty title="Add an influencer to this campaign">
              Choose who does what, how much the brand pays, and your commission. The app works out the rest.
            </Empty>
          )}
        </div>
      </Panel>
      {money && <Tracking d={d} pay={pay} now={now} />}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Details">
          {d.brief && <p className="mb-4 max-w-[68ch] whitespace-pre-line">{d.brief}</p>}
          <Facts
            items={[
              ["Starts", day(d.startsOn)],
              ["All posts live by", day(d.dueOn)],
              ["Brand should pay by", day(d.paymentDueOn)],
              ...extra.map((f): [string, string] => {
                const v = d.custom[f.key];
                return [f.label, v === true ? "Yes" : v === false || v == null ? "" : f.type === "date" ? day(String(v)) : String(v)];
              }),
              ["Private notes", d.notes && <span className="whitespace-pre-line">{d.notes}</span>],
            ]}
          />
        </Panel>
        <History entity="deal" id={id} money={money} title="History" limit={15} />
      </div>
    </>
  );
}
/** Who has paid, who is still to be paid, and what was checked with the bank. A record only: no money moves here. */
async function Tracking({ d, pay, now }: { d: Deal; pay: boolean; now: string }) {
  const T = d.totals,
    lost = d.cancelled,
    m = await getMasters(),
    fields = await paymentFields(),
    records = [...d.records].sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.id - a.id);
  const statusF: Field[] = [
    {
      name: "step",
      label: "Status",
      type: "select",
      required: true,
      wide: true,
      options: PAYOUT_STEPS.map((x) => ({ value: x, label: PAY_STATE[x as keyof typeof PAY_STATE].label })),
      hint: "Partially paid, Paid and Overdue are set by the app, from the payments you record and the date.",
    },
    { name: "dueOn", label: "Pay by", type: "date", wide: true },
  ];
  return (
    <section id="payments" className="mt-6 scroll-mt-20">
      <h2 className="title mb-1 text-[1.125rem]">Payment tracking</h2>
      <p className="mb-3 text-soft">
        Record payments here after they happen outside the app. {d.brand.name} and each influencer see their own status.
      </p>
      <div className="space-y-4">
        <Panel title={`From ${d.brand.name}`} action={<BrandPayBadge state={d.brandState} />}>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <dl className="flex flex-wrap gap-x-10 gap-y-3">
              {[
                ["Price", rupees(T.total)],
                ["Received", rupees(T.received)],
                [lost ? "Left with you" : "Still owes", rupees(lost ? T.received - T.paidOut : Math.max(T.toCollect, 0))],
                ["Due", day(d.paymentDueOn) || "No date"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[0.875rem] text-soft">{k}</dt>
                  <dd className="num font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {pay && (
              <div className="flex flex-wrap gap-2">
                {!lost && T.toCollect > 0 && (
                  <DialogButton className="btn btn-main btn-small" label="Record money received" title={`Received from ${d.brand.name}`}>
                    <SmartForm
                      fields={fields}
                      initial={{ amount: T.toCollect, paidOn: now }}
                      submit="Save record"
                      action={addPayment.bind(null, d.id, "in", null)}
                    />
                  </DialogButton>
                )}
                {T.received > 0 && (lost || T.toCollect < 0) && (
                  <DialogButton className="btn btn-line btn-small" label="Record money returned" title={`Returned to ${d.brand.name}`}>
                    <SmartForm
                      fields={fields}
                      initial={{ amount: lost ? T.received : -T.toCollect, paidOn: now }}
                      submit="Save record"
                      action={addPayment.bind(null, d.id, "back", null)}
                    />
                  </DialogButton>
                )}
              </div>
            )}
          </div>
        </Panel>
        <Panel flush title="To influencers">
          {d.people.length ? (
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Influencer</th>
                  <th className="right">Agreed</th>
                  <th className="right">Paid</th>
                  <th className="right">Left</th>
                  <th>Pay by</th>
                  <th>Status</th>
                  {pay && (
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {d.people.map((p) => (
                  <tr key={p.influencerId}>
                    <td className="lead font-medium">{p.name}</td>
                    <td data-label="Agreed" className="right num">
                      {rupees(p.due)}
                    </td>
                    <td data-label="Paid" className="right num">
                      {rupees(p.paid)}
                    </td>
                    <td data-label="Left" className={`right num ${p.balance < 0 ? "text-bad" : ""}`}>
                      {p.balance < 0 ? `${rupees(-p.balance)} too much` : rupees(p.balance)}
                    </td>
                    <td data-label="Pay by" className="num whitespace-nowrap">
                      {day(p.dueOn) || "No date"}
                    </td>
                    <td data-label="Status">
                      <PayBadge state={p.state} />
                    </td>
                    {pay && (
                      <td className="right act">
                        <span className="inline-flex flex-wrap gap-1.5 lg:justify-end">
                          {!lost && p.balance > 0 && (
                            <DialogButton className="btn btn-line btn-small" label="Record payment" title={`Paid to ${p.name}`}>
                              <SmartForm
                                fields={fields}
                                initial={{ amount: p.balance, paidOn: now }}
                                submit="Save record"
                                action={addPayment.bind(null, d.id, "out", p.influencerId)}
                                before={
                                  T.received <= 0 ? (
                                    <p className="note mb-4">The brand has not paid anything for this campaign yet.</p>
                                  ) : undefined
                                }
                              />
                            </DialogButton>
                          )}
                          {p.state !== "paid" && (
                            <DialogButton
                              className="btn btn-text btn-small"
                              label="Status"
                              ariaLabel={`Change the payment status of ${p.name}`}
                              title={`${p.name}'s payment`}
                            >
                              <SmartForm
                                fields={statusF}
                                initial={{ step: p.step, dueOn: p.dueOn }}
                                submit="Save status"
                                action={savePayout.bind(null, d.id, p.influencerId)}
                              />
                            </DialogButton>
                          )}
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="No influencers yet" />
          )}
        </Panel>
      </div>
      <Panel flush className="mt-4" title="Recorded payments">
        {records.length ? (
          <table className="grid-table">
            <thead>
              <tr>
                <th>Transaction</th>
                <th>Date</th>
                <th>From or to</th>
                <th>Method and reference</th>
                <th>Status</th>
                <th className="right">Amount</th>
                {pay && (
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {records.map((p) => {
                const who = p.direction === "out" ? (d.people.find((x) => x.influencerId === p.influencerId)?.name ?? "") : d.brand.name;
                return (
                  <tr key={p.id} className={p.removedAt ? "text-soft" : ""}>
                    <td className="lead num whitespace-nowrap font-medium">{paymentNo(p.id)}</td>
                    <td data-label="Date" className="num whitespace-nowrap">
                      {day(p.paidOn)}
                    </td>
                    <td data-label={p.direction === "in" ? "From" : "To"}>
                      {p.direction === "in" ? "From " : p.direction === "out" ? "To " : "Returned to "}
                      {who}
                      {p.note && <span className="block text-[0.875rem] text-soft">{p.note}</span>}
                    </td>
                    <td data-label="Method">
                      {(p.methodId || p.reference) && (
                        <span>
                          {m.name(p.methodId)}
                          {p.reference && <span className="num block break-all text-[0.875rem] text-soft">{p.reference}</span>}
                        </span>
                      )}
                    </td>
                    <td data-label="Status">
                      <PaidStatus
                        removed={p.removedAt && (p.removedBy || "the office")}
                        checked={p.verifiedAt && (p.verifiedBy || "the office")}
                      />
                    </td>
                    <td data-label="Amount" className={`right num font-semibold ${p.removedAt ? "line-through" : ""}`}>
                      {rupees(p.amount)}
                    </td>
                    {pay && (
                      <td className="right act">
                        {!p.removedAt && (
                          <span className="inline-flex gap-1">
                            {p.verifiedAt ? (
                              <ActButton className="btn btn-text btn-small" action={verifyPayment.bind(null, p.id, false)}>
                                Undo check
                              </ActButton>
                            ) : (
                              <ActButton
                                className="btn btn-text btn-small"
                                title={`Is ${paymentNo(p.id)} in the bank?`}
                                confirm={`Compare it with the bank or UPI statement first: ${rupees(p.amount)} on ${day(p.paidOn)}${p.reference ? `, reference ${p.reference}` : ""}.`}
                                calm
                                confirmLabel="Yes, it is there"
                                action={verifyPayment.bind(null, p.id, true)}
                              >
                                Check with bank
                              </ActButton>
                            )}
                            <ActButton
                              className="btn btn-text btn-small text-bad"
                              title="Remove this record?"
                              confirm={`${rupees(p.amount)} dated ${day(p.paidOn)} will be crossed out and left out of the totals. It stays visible here.`}
                              confirmLabel="Remove"
                              action={removePayment.bind(null, p.id)}
                            >
                              Remove
                            </ActButton>
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Empty title="Nothing recorded yet" />
        )}
      </Panel>
    </section>
  );
}
