import Link from "next/link";
import { ChevronRight, CircleAlert } from "lucide-react";
import type { Task } from "@/lib/metrics";
import { day, rupees } from "@/lib/format";
import { paymentNo } from "@/lib/flow";
import { Badge, Empty, tone } from "./bits";

/** Things to do, each one opening the right page. */
/** Late things come first, so the ones left out are always the least urgent. */
const MOST = 50;
export const Tasks = ({ items, empty }: { items: Task[]; empty: string }) =>
  items.length ? (
    <ul className="rows">
      {items.slice(0, MOST).map((x, i) => (
        <li key={i}>
          <Link href={x.href} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-page md:px-5">
            {x.late ? (
              <CircleAlert size={18} className="shrink-0 text-bad" aria-label="Late" />
            ) : (
              <i aria-hidden className="mx-[5px] h-2 w-2 shrink-0 rounded-full bg-brand" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{x.text}</span>
              <span className="block truncate text-[0.875rem] text-soft">{x.more}</span>
            </span>
            <ChevronRight size={17} aria-hidden className="shrink-0 text-soft" />
          </Link>
        </li>
      ))}
      {items.length > MOST && (
        <li className="px-4 py-3 text-[0.875rem] text-soft md:px-5">And {items.length - MOST} more. They move up as you finish these.</li>
      )}
    </ul>
  ) : (
    <Empty title="You are all caught up">{empty}</Empty>
  );

/** Where a payment record stands, with the office person who checked or removed it underneath. */
export const PaidStatus = ({ removed, checked }: { removed?: string | null | false; checked?: string | null | false }) => (
  <span className="inline-block">
    {removed ? (
      <Badge color={tone.bad}>Removed</Badge>
    ) : checked ? (
      <Badge color={tone.good}>Checked</Badge>
    ) : (
      <Badge color={tone.busy}>Recorded</Badge>
    )}
    {(removed || checked) && <span className="mt-0.5 block text-[0.875rem] text-soft">by {removed || checked}</span>}
  </span>
);

/** A list of recorded payments, with only what this viewer may know. */
export type PaymentRow = {
  id: number;
  paidOn: string;
  amount: number;
  title: string;
  href?: string;
  who?: string;
  kind?: string;
  method: string;
  reference: string;
  verified: boolean;
  removed?: string;
  left?: number | null;
};
export function PaymentTable({
  rows,
  who,
  kind,
  left,
  one,
  empty,
}: {
  rows: PaymentRow[];
  who?: string;
  kind?: boolean;
  left?: boolean;
  /** all from the same campaign, so its name is left out */ one?: boolean;
  empty: string;
}) {
  if (!rows.length) return <Empty title="No payments yet">{empty}</Empty>;
  return (
    <table className="grid-table">
      <thead>
        <tr>
          <th>Transaction</th>
          <th>Date</th>
          {who && <th>{who}</th>}
          {!one && <th>Campaign</th>}
          {kind && <th>Type</th>}
          <th>Method and reference</th>
          <th>Status</th>
          <th className="right">Amount</th>
          {left && <th className="right">Left to pay</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} className={p.removed ? "text-soft" : ""}>
            <td className="lead num whitespace-nowrap font-medium">{paymentNo(p.id)}</td>
            <td data-label="Date" className="num whitespace-nowrap">
              {day(p.paidOn)}
            </td>
            {who && <td data-label={who}>{p.who}</td>}
            {!one && (
              <td data-label="Campaign">
                {p.href ? (
                  <Link href={p.href} className="open">
                    {p.title}
                  </Link>
                ) : (
                  p.title
                )}
              </td>
            )}
            {kind && <td data-label="Type">{p.kind}</td>}
            <td data-label="Method">
              {(p.method || p.reference) && (
                <span>
                  {p.method}
                  {p.reference && <span className="num block break-all text-[0.875rem] text-soft">{p.reference}</span>}
                </span>
              )}
            </td>
            <td data-label="Status">
              {p.removed ? (
                <PaidStatus removed={p.removed} />
              ) : p.verified ? (
                <Badge color={tone.good}>Checked with bank</Badge>
              ) : (
                <PaidStatus />
              )}
            </td>
            <td data-label="Amount" className={`right num font-semibold ${p.removed ? "line-through" : ""}`}>
              {rupees(p.amount)}
            </td>
            {left && (
              <td data-label="Left to pay" className="right num">
                {p.left === null || p.left === undefined ? "" : rupees(p.left)}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
