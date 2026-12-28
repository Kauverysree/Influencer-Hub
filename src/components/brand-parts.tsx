import Link from "next/link";
import type { BrandDeal, BrandRequest } from "@/lib/portal-data";
import { day, rupees } from "@/lib/format";
import { Badge, postTone, tone } from "./bits";
import { Avatar } from "./avatar";
import { CheckButtons } from "./portal-client";

const POST_FOR_BRAND: Record<string, [string, string]> = {
  waiting: ["Not posted yet", tone.calm],
  office: ["We are checking it", tone.busy],
  shared: ["Your turn to check", tone.warn],
  brand_ok: ["You are happy with it", tone.good],
  brand_changes: ["You asked for changes", tone.warn],
  changes: ["Changes being made", tone.busy],
  approved: ["Approved", postTone("approved")],
};
/** One influencer's work, as the brand sees it. */
export const BrandWork = ({
  i,
  canCheck,
  money,
  title,
}: {
  i: BrandDeal["items"][number];
  canCheck: boolean;
  money: boolean;
  title?: string;
}) => {
  const [label, color] = i.confirmed ? POST_FOR_BRAND[i.post] : ["We are confirming dates", tone.warn];
  return (
    <article className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-4 md:px-5">
      <div className="flex min-w-0 gap-3">
        <Avatar name={i.name} photo={i.photo} size={40} />
        <div className="min-w-0">
          {i.slug ? (
            <Link href={`/partner/influencers/${i.slug}`} className="open">
              {i.name}
            </Link>
          ) : (
            <p className="font-medium">{i.name}</p>
          )}
          <p>
            {i.quantity > 1 && `${i.quantity} × `}
            {i.work}
            {i.dueOn && <span className="text-soft">, by {day(i.dueOn)}</span>}
          </p>
          {title && <p className="text-[0.875rem] text-soft">{title}</p>}
          {i.details && !title && <p className="mt-1 whitespace-pre-line text-[0.875rem] text-soft">{i.details}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <Badge color={color}>{label}</Badge>
            {i.postUrl && (
              <a href={i.postUrl} target="_blank" rel="noopener noreferrer" className="link text-[0.875rem]">
                Open the post
              </a>
            )}
          </p>
          {i.myFeedback && (
            <p className="mt-1.5 text-[0.875rem]">
              <span className="text-soft">You wrote: </span>
              {i.myFeedback}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2.5 md:items-end">
        {money && !title && <p className="num font-semibold">{rupees(i.price)}</p>}
        {i.post === "shared" && canCheck && <CheckButtons id={i.id} name={i.name} />}
      </div>
    </article>
  );
};
/** Where a request stands, in the brand's words. */
const STEP_FOR_BRAND: Record<string, [string, string]> = {
  new: ["We are looking at it", tone.warn],
  info: ["We have a question", tone.bad],
  approved: ["Approved, asking the influencer", tone.busy],
  accepted: ["Influencer said yes", tone.good],
  declined: ["Influencer cannot do it", tone.bad],
  campaign: ["Now a campaign", tone.good],
  rejected: ["Not approved", tone.bad],
  withdrawn: ["You took it back", tone.calm],
};
export const RequestStep = ({ state }: { state: BrandRequest["state"] }) => (
  <Badge color={STEP_FOR_BRAND[state]?.[1]}>{STEP_FOR_BRAND[state]?.[0] ?? state}</Badge>
);
/** Payments with what was still left on that campaign after each one. */
export function transactionsOf(deals: BrandDeal[]) {
  return deals
    .flatMap((d) => {
      let left = d.total;
      return [...d.payments]
        .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.id - b.id)
        .map((p) => {
          left += p.back ? p.amount : -p.amount;
          return {
            ...p,
            dealId: d.id,
            title: d.title,
            href: `/partner/deals/${d.id}`,
            kind: p.back ? "Returned to you" : "You paid",
            left: d.cancelled ? null : Math.max(left, 0),
          };
        });
    })
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.id - a.id);
}
