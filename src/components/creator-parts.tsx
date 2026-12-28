import Link from "next/link";
import type { CreatorDeal, CreatorRequest } from "@/lib/portal-data";
import { ANSWERS, POST_STATUS } from "@/lib/config";
import { campaignNo } from "@/lib/flow";
import { day, rupees } from "@/lib/format";
import { Badge, PayBadge, postTone, tone } from "./bits";
import { Logo } from "./avatar";
import { AnswerButtons, PostButton } from "./portal-client";

/** Everything that waits for the influencer's yes or no, from both places it can come from. */
export type Offer = {
  key: string;
  kind: "request" | "work";
  id: number;
  no: string;
  title: string;
  brand: string;
  brief: string;
  work: string;
  quantity: number;
  dueOn: string | null;
  amount: number;
};
export const openOffers = (requests: CreatorRequest[], deals: CreatorDeal[]): Offer[] => [
  ...requests
    .filter((r) => r.state === "approved")
    .map((r) => ({
      key: `r${r.id}`,
      kind: "request" as const,
      id: r.id,
      no: r.no,
      title: r.title,
      brand: r.brand,
      brief: r.brief,
      work: r.work,
      quantity: r.quantity,
      dueOn: r.neededBy,
      amount: r.amount,
    })),
  ...deals
    .filter((d) => !d.cancelled)
    .flatMap((d) =>
      d.items
        .filter((i) => i.answer === "offered")
        .map((i) => ({
          key: `w${i.id}`,
          kind: "work" as const,
          id: i.id,
          no: campaignNo(d.dealId),
          title: d.title,
          brand: d.brand,
          brief: i.details || d.brief,
          work: i.work,
          quantity: i.quantity,
          dueOn: i.dueOn,
          amount: i.amount,
        })),
    ),
];
export const OfferCard = ({ o, canAnswer, money }: { o: Offer; canAnswer: boolean; money: boolean }) => (
  <article className="px-4 py-4 md:px-5">
    <div className="flex items-start gap-3">
      <Logo name={o.brand} size={40} />
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold leading-snug">{o.title}</h3>
        <p className="text-soft">
          {o.brand}, <span className="num">{o.no}</span>
        </p>
      </div>
      {money && (
        <p className="text-right">
          <span className="title num block text-[1.125rem]">{rupees(o.amount)}</span>
          <span className="text-[0.8125rem] text-soft">You get</span>
        </p>
      )}
    </div>
    <p className="mt-3 font-medium">
      {o.quantity > 1 && `${o.quantity} × `}
      {o.work}
      {o.dueOn && `, post by ${day(o.dueOn)}`}
    </p>
    {o.brief && <p className="mt-1 max-w-[68ch] whitespace-pre-line">{o.brief}</p>}
    <div className="mt-4">
      {canAnswer ? <AnswerButtons id={o.id} kind={o.kind} title={o.title} /> : <p className="text-soft">Call us to accept.</p>}
    </div>
  </article>
);
export const DealCard = ({ d, money }: { d: CreatorDeal; money: boolean }) => (
  <article className="px-4 py-4 md:px-5">
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="flex min-w-0 items-start gap-3">
        <Logo name={d.brand} size={40} />
        <div>
          <h2 className="font-semibold leading-snug">{d.title}</h2>
          <p className="text-soft">
            {d.brand}, <span className="num">{campaignNo(d.dealId)}</span>
          </p>
        </div>
      </div>
      <Badge color={d.cancelled ? tone.calm : d.stage.color}>{d.cancelled ? "Cancelled" : d.stage.name}</Badge>
    </div>
    {d.brief && <p className="mt-3 max-w-[68ch] whitespace-pre-line text-soft">{d.brief}</p>}
    <ul className="mt-3 space-y-3">
      {d.items.map((i) => (
        <li key={i.id} className="rounded-lg border border-line px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div>
              <p className="font-medium">
                {i.quantity > 1 && `${i.quantity} × `}
                {i.work}
                {i.dueOn && <span className="font-normal text-soft">, post by {day(i.dueOn)}</span>}
              </p>
              {i.details && <p className="whitespace-pre-line text-[0.875rem]">{i.details}</p>}
            </div>
            <span className="flex flex-wrap items-center gap-2">
              {i.postUrl && (
                <a className="link text-[0.875rem]" href={i.postUrl} target="_blank" rel="noopener noreferrer">
                  Open the post
                </a>
              )}
              {i.answer === "accepted" ? (
                <Badge color={i.postStatus === "submitted" ? tone.warn : postTone(i.postStatus)}>
                  {i.postStatus === "submitted" ? "Being checked" : POST_STATUS[i.postStatus]}
                </Badge>
              ) : (
                <Badge>{ANSWERS[i.answer]}</Badge>
              )}
              {!d.cancelled && i.answer === "accepted" && ["waiting", "changes", "submitted"].includes(i.postStatus) && (
                <PostButton id={i.id} url={i.postUrl} />
              )}
            </span>
          </div>
          {i.postStatus === "changes" && i.feedback && (
            <p className="note mt-3">
              <span className="font-semibold">Please change: </span>
              {i.feedback}
            </p>
          )}
        </li>
      ))}
    </ul>
    {money && d.pay.agreed > 0 && (
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
        <PayBadge state={d.pay.state} />
        <span>
          Agreed <b className="num font-semibold">{rupees(d.pay.agreed)}</b>
        </span>
        <span>
          Paid <b className="num font-semibold">{rupees(d.pay.paid)}</b>
        </span>
        {d.pay.left > 0 && !d.cancelled && (
          <span>
            Left <b className="num font-semibold">{rupees(d.pay.left)}</b>
            {d.pay.dueOn && <span className="text-soft">, by {day(d.pay.dueOn)}</span>}
          </span>
        )}
        <Link className="link" href="/creator/earnings">
          Details
        </Link>
      </div>
    )}
  </article>
);
