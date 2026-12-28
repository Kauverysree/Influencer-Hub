import Link from "next/link";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { getMasters } from "@/lib/masters";
import { dealsForInfluencer, requestsForInfluencer } from "@/lib/portal-data";
import { day, rupees, dayOf } from "@/lib/format";
import { stateOf } from "@/lib/metrics";
import { Badge, Empty, PageHead, paged, Pager, Panel } from "@/components/bits";
import { OfferCard, openOffers } from "@/components/creator-parts";
import { answerTone } from "@/components/bits";
export const metadata = { title: "Requests" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    m = await getMasters(),
    money = s.influencerLogin.seeMoney,
    q = await searchParams;
  const [requests, deals] = await Promise.all([
    s.modules.requests ? requestsForInfluencer(me.influencerId!) : [],
    s.modules.deals ? dealsForInfluencer(me.influencerId!) : [],
  ]);
  const open = openOffers(requests, deals);
  const past = [
      ...requests
        .filter((r) => r.state !== "approved")
        .map((r) => ({
          key: `r${r.id}`,
          no: r.no,
          title: r.title,
          brand: r.brand,
          work: r.work,
          amount: r.amount,
          on: r.answeredAt ? dayOf(r.answeredAt) : "",
          label: r.state === "campaign" ? "Now a campaign" : r.state === "accepted" ? "You accepted" : "You declined",
          color: r.state === "campaign" ? stateOf(m, "campaign").color : answerTone(r.state),
          campaign: r.state === "campaign",
        })),
      ...deals.flatMap((d) =>
        d.items
          .filter((i) => !i.fromRequest && i.answer === "declined")
          .map((i) => ({
            key: `w${i.id}`,
            no: "",
            title: d.title,
            brand: d.brand,
            work: i.work,
            amount: i.amount,
            on: "",
            label: "You declined",
            color: answerTone("declined"),
            campaign: false,
          })),
      ),
    ],
    at = paged(past, q);
  return (
    <>
      <PageHead title="Requests" note="The office checks every request from a brand before it reaches you." />
      <Panel flush title="Waiting for your answer" action={open.length > 0 && <span className="num text-soft">{open.length}</span>}>
        <div className="rows">
          {open.map((o) => (
            <OfferCard key={o.key} o={o} canAnswer={s.influencerLogin.canAnswer} money={money} />
          ))}
          {!open.length && (
            <Empty title="No new requests">Keep your profile and numbers fresh, so the office can suggest you to more brands.</Empty>
          )}
        </div>
      </Panel>
      <Panel flush className="mt-4" title="Answered">
        {at.total ? (
          <>
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Brand</th>
                  <th>Work</th>
                  <th>Answered</th>
                  <th>Status</th>
                  {money && <th className="right">Amount</th>}
                </tr>
              </thead>
              <tbody>
                {at.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="lead">
                      <span className="font-medium">{r.title}</span>
                      <span className="num block text-[0.875rem] text-soft">{r.no}</span>
                    </td>
                    <td data-label="Brand">{r.brand}</td>
                    <td data-label="Work">{r.work}</td>
                    <td data-label="Answered" className="num">
                      {day(r.on)}
                    </td>
                    <td data-label="Status">
                      {r.campaign ? (
                        <Link href="/creator/deals">
                          <Badge color={r.color}>{r.label}</Badge>
                        </Link>
                      ) : (
                        <Badge color={r.color}>{r.label}</Badge>
                      )}
                    </td>
                    {money && (
                      <td data-label="Amount" className="right num">
                        {rupees(r.amount)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager at={at} path="/creator/requests" q={q} />
          </>
        ) : (
          <Empty title="No answers yet" />
        )}
      </Panel>
    </>
  );
}
