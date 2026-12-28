import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForInfluencer, paymentsForInfluencer, requestsForInfluencer } from "@/lib/portal-data";
import { completeness, profileOf } from "@/lib/profile";
import { notesFor } from "@/lib/shell-data";
import { day, plural, rupees } from "@/lib/format";
import { KIND_COLORS, perSlot, readPeriod, slots, sum } from "@/lib/metrics";
import { Badge, Empty, Figures, PageHead, Panel, PayBadge, postTone } from "@/components/bits";
import { Split, Trend } from "@/components/charts";
import { OfferCard, openOffers } from "@/components/creator-parts";
import { PostButton } from "@/components/portal-client";
export const metadata = { title: "Dashboard" };
export default async function Page() {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    id = me.influencerId!,
    on = s.modules.deals,
    money = on && s.influencerLogin.seeMoney;
  const [p, deals, requests, paid, notes] = await Promise.all([
    profileOf(id, "own"),
    on ? dealsForInfluencer(id) : [],
    s.modules.requests ? requestsForInfluencer(id) : [],
    money ? paymentsForInfluencer(id) : [],
    notesFor(me.id),
  ]);
  if (!p) return null;
  const offers = openOffers(requests, deals),
    todo = deals
      .filter((d) => !d.cancelled)
      .flatMap((d) =>
        d.items
          .filter((i) => i.answer === "accepted" && ["waiting", "changes"].includes(i.postStatus))
          .map((i) => ({ ...i, title: d.title, brand: d.brand })),
      )
      .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"));
  const live = deals.filter((d) => d.live),
    coming = live
      .filter((d) => d.pay.left > 0 && !["cancelled", "paid"].includes(d.pay.state))
      .sort((a, b) => (a.pay.dueOn ?? "9999").localeCompare(b.pay.dueOn ?? "9999"));
  const answered = [
      ...requests.map((r) => r.state),
      ...deals.flatMap((d) =>
        d.items
          .filter((i) => !i.fromRequest)
          .map((i) => (i.answer === "accepted" ? "accepted" : i.answer === "declined" ? "declined" : "approved")),
      ),
    ],
    n = (k: string[]) => answered.filter((x) => k.includes(x)).length;
  const axis = slots(readPeriod({})),
    done = completeness(p),
    late = coming.filter((d) => d.pay.state === "overdue");
  return (
    <>
      <PageHead
        title={
          <>
            Hello, <em>{p.name.split(" ")[0]}</em>
          </>
        }
        note={p.status !== "active" ? "The office is still checking your profile." : undefined}
      >
        <Link href="/creator/profile" className="btn btn-line">
          See my profile
        </Link>
      </PageHead>
      {money && (
        <Figures
          className="mb-4"
          items={[
            {
              label: "Total earned",
              value: rupees(sum(live, (d) => d.pay.agreed)),
              note: plural(live.length, "confirmed campaign"),
              href: "/creator/earnings",
            },
            { label: "Paid to you", value: rupees(sum(live, (d) => d.pay.paid)), href: "/creator/earnings" },
            {
              label: "Still to come",
              value: rupees(sum(coming, (d) => d.pay.left)),
              note: late.length ? <span className="font-medium text-bad">{plural(late.length, "payment")} late</span> : undefined,
              href: "/creator/earnings",
            },
            {
              label: "Next payment",
              value: coming[0] ? rupees(coming[0].pay.left) : "None",
              note: coming[0] ? `${coming[0].title}${coming[0].pay.dueOn ? `, by ${day(coming[0].pay.dueOn)}` : ""}` : "Nothing is waiting",
              href: "/creator/earnings",
            },
          ]}
        />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="space-y-4">
          <Panel
            flush
            title={
              <>
                Waiting for <em>your answer</em>
              </>
            }
            action={offers.length > 0 && <span className="num text-soft">{offers.length}</span>}
          >
            <div className="rows">
              {offers.slice(0, 3).map((o) => (
                <OfferCard key={o.key} o={o} canAnswer={s.influencerLogin.canAnswer} money={s.influencerLogin.seeMoney} />
              ))}
              {!offers.length && (
                <Empty title="No new requests">When the office approves a brand&rsquo;s request for you, it shows up here.</Empty>
              )}
              {offers.length > 3 && (
                <p className="px-4 py-3 md:px-5">
                  <Link className="link" href="/creator/requests">
                    See all {offers.length} requests
                  </Link>
                </p>
              )}
            </div>
          </Panel>
          {on && (
            <Panel
              flush
              title={
                <>
                  Posts <em>to finish</em>
                </>
              }
            >
              {todo.length ? (
                <ul className="rows">
                  {todo.slice(0, 5).map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {i.quantity > 1 && `${i.quantity} × `}
                          {i.work} for {i.brand}
                        </p>
                        <p className="text-[0.875rem] text-soft">
                          {i.title}
                          {i.dueOn && `, post by ${day(i.dueOn)}`}
                        </p>
                        {i.postStatus === "changes" && (
                          <p className="mt-1 text-[0.875rem]">
                            <Badge color={postTone("changes")}>Changes asked</Badge> {i.feedback}
                          </p>
                        )}
                      </div>
                      <PostButton id={i.id} url={i.postUrl} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="Nothing to post right now" />
              )}
            </Panel>
          )}
          {money && (
            <Panel
              title={
                <>
                  Payments received <em>by month</em>
                </>
              }
              action={
                <Link className="link text-[0.875rem]" href="/creator/earnings">
                  See earnings
                </Link>
              }
            >
              <Trend
                money
                label="Payments received in each of the last 12 months"
                labels={axis.map((x) => x.name)}
                series={[
                  {
                    name: "Received",
                    values: perSlot(
                      axis,
                      paid.map((x) => ({ on: x.paidOn, value: x.amount })),
                    ),
                  },
                ]}
                height={200}
              />
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel
            title={
              <>
                Your profile is <em>{done.share}% complete</em>
              </>
            }
          >
            <div className="h-2 overflow-hidden rounded-full bg-[#eceef3]" role="img" aria-label={`${done.share}% complete`}>
              <div className="h-full bg-brand" style={{ width: `${done.share}%` }} />
            </div>
            {done.missing.length ? (
              <ul className="mt-3">
                {done.missing.slice(0, 4).map((x) => (
                  <li key={x.label}>
                    <Link href={x.href} className="-mx-2 flex min-h-9 items-center justify-between rounded-md px-2 hover:bg-page">
                      {x.label}
                      <ChevronRight size={16} aria-hidden className="text-soft" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-soft">Brands see everything they need. Update your numbers once a month.</p>
            )}
          </Panel>
          <Panel title="Requests" action={<b className="title num text-lg">{answered.length}</b>}>
            <Split
              parts={[
                { name: "Waiting for you", value: n(["approved"]), color: "#F6B795", href: "/creator/requests" },
                { name: "Accepted", value: n(["accepted", "campaign"]), color: "#7CCFB4", href: "/creator/requests" },
                { name: "Declined", value: n(["declined"]), color: "#F3A6B9", href: "/creator/requests" },
              ]}
            />
          </Panel>
          {on && (
            <Panel title="Campaigns" action={<b className="title num text-lg">{deals.length}</b>}>
              <Split
                parts={[
                  {
                    name: "Active",
                    value: deals.filter((d) => d.stage.kind === "active").length,
                    color: KIND_COLORS.active,
                    href: "/creator/deals",
                  },
                  {
                    name: "Completed",
                    value: deals.filter((d) => d.stage.kind === "done").length,
                    color: KIND_COLORS.done,
                    href: "/creator/deals",
                  },
                  {
                    name: "Being planned",
                    value: deals.filter((d) => d.stage.kind === "enquiry").length,
                    color: KIND_COLORS.enquiry,
                    href: "/creator/deals",
                  },
                ]}
              />
            </Panel>
          )}
          {money && (
            <Panel
              flush
              title={
                <>
                  Upcoming <em>payments</em>
                </>
              }
            >
              <ul className="rows">
                {coming.slice(0, 5).map((d) => (
                  <li key={d.dealId} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{d.title}</p>
                      <p className="num text-[0.875rem] text-soft">{d.pay.dueOn ? `By ${day(d.pay.dueOn)}` : "No date yet"}</p>
                    </div>
                    <span className="flex flex-col items-end gap-1">
                      <span className="num font-semibold">{rupees(d.pay.left)}</span>
                      <PayBadge state={d.pay.state} />
                    </span>
                  </li>
                ))}
                {!coming.length && <li className="px-4 py-5 text-soft md:px-5">Nothing is waiting.</li>}
              </ul>
            </Panel>
          )}
          <Panel
            flush
            title={
              <>
                Recent <em>news</em>
              </>
            }
          >
            <ul className="rows">
              {notes.slice(0, 6).map((x) => (
                <li key={x.id}>
                  <Link href={x.link || "/creator"} className="block px-4 py-2.5 hover:bg-page md:px-5">
                    {x.title}
                    <span className="block text-[0.875rem] text-soft">{x.at}</span>
                  </Link>
                </li>
              ))}
              {!notes.length && <li className="px-4 py-5 text-soft md:px-5">Nothing yet.</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
