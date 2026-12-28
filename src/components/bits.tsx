import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BRAND_PAY, PAY_STATE } from "@/lib/config";
import { soft } from "@/lib/colors";

export function PageHead({
  title,
  children,
  back,
  note,
}: {
  title: ReactNode;
  children?: ReactNode;
  back?: { href: string; label: string };
  note?: ReactNode;
}) {
  return (
    <div className="mb-5">
      {back && (
        <Link
          href={back.href}
          className="-ml-1.5 mb-2 inline-flex min-h-8 items-center gap-0.5 rounded-md pr-2 text-[0.875rem] text-soft hover:text-ink"
        >
          <ChevronLeft size={17} aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="title text-[1.5rem] leading-tight">{title}</h1>
          {note && <div className="mt-1 max-w-2xl text-soft">{note}</div>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}
export const Badge = ({ color = "#D0CBDD", children }: { color?: string | null; children: ReactNode }) => (
  <span className="chip" style={{ "--c": soft(color ?? "#D0CBDD") } as CSSProperties}>
    {children}
  </span>
);
export const tone = { good: "#93D7AE", warn: "#F6B795", bad: "#F3A6B9", calm: "#D0CBDD", busy: "#A3CBF5" };
export const answerTone = (a: string) =>
  ({ draft: tone.calm, offered: tone.warn, accepted: tone.good, declined: tone.bad })[a] ?? tone.calm;
export const postTone = (a: string) =>
  ({
    waiting: tone.calm,
    submitted: tone.warn,
    shared: tone.busy,
    brand_ok: tone.good,
    brand_changes: tone.warn,
    changes: tone.bad,
    approved: tone.good,
  })[a] ?? tone.calm;
export const statusTone = (a: string) =>
  ({ active: tone.good, pending: tone.warn, inactive: tone.calm, blocked: tone.bad })[a] ?? tone.calm;
export const PayBadge = ({ state }: { state: keyof typeof PAY_STATE }) => (
  <Badge color={PAY_STATE[state].color}>{PAY_STATE[state].label}</Badge>
);
export const BrandPayBadge = ({ state }: { state: keyof typeof BRAND_PAY }) => (
  <Badge color={BRAND_PAY[state].color}>{BRAND_PAY[state].label}</Badge>
);

export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="px-5 py-10 text-center">
    <p className="font-semibold">{title}</p>
    {children && <div className="mx-auto mt-1 max-w-md text-soft">{children}</div>}
    {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
  </div>
);
type Tab = { href: string; label: string; key: string; count?: number };
export function Tabs({ items, now }: { items: Tab[]; now: string }) {
  return (
    <nav className="mb-5 flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]" aria-label="Sections">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          scroll={false}
          aria-current={now === i.key ? "page" : undefined}
          className={`-mb-px flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 focus-visible:outline-offset-[-2px] ${now === i.key ? "border-brand font-semibold" : "border-transparent text-soft hover:text-ink"}`}
        >
          {i.label}
          {i.count ? <span className="num text-[0.8125rem] font-normal text-soft">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
/** One block of a page: a heading, an optional button beside it, and the content. */
export function Panel({
  title,
  note,
  action,
  children,
  flush,
  className = "",
}: {
  title?: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  /** for tables and lists that run to the edge */ flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {(title || action) && (
        <div
          className={`flex min-h-[3.25rem] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 md:px-5 ${flush ? "border-b border-line" : "pt-3"}`}
        >
          <div className="min-w-0">
            <h2 className="title text-[1rem]">{title}</h2>
            {note && <p className="text-[0.875rem] text-soft">{note}</p>}
          </div>
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={flush ? "" : `px-4 pb-4 md:px-5 md:pb-5 ${title || action ? "pt-1" : "pt-4 md:pt-5"}`}>{children}</div>
    </section>
  );
}
export const Facts = ({ items, wide }: { items: [string, ReactNode][]; wide?: boolean }) => (
  <dl className={wide ? "grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3" : "grid grid-cols-[auto_1fr] gap-x-6 gap-y-2"}>
    {items
      .filter(([, v]) => v !== "" && v !== null && v !== undefined && v !== false)
      .map(([k, v]) => (
        <div key={k} className={wide ? "min-w-0" : "contents"}>
          <dt className="text-soft">{k}</dt>
          <dd className="min-w-0 break-words font-medium">{v}</dd>
        </div>
      ))}
  </dl>
);
/** A strip of figures that belong together. The first one is the main one. */
export type Figure = { label: string; value: ReactNode; note?: ReactNode; href?: string; bad?: boolean };
export const Figures = ({ items, className = "" }: { items: Figure[]; className?: string }) => (
  <dl
    className={`panel grid grid-cols-2 overflow-hidden ${items.length % 3 === 0 && items.length < 7 ? "lg:grid-cols-3" : "lg:grid-cols-4"} ${items.length === 3 ? "max-sm:grid-cols-1" : ""} ${className}`}
  >
    {items.map((i) => (
      <div key={i.label} className="relative -mb-px -mr-px border-b border-r border-line px-4 py-3 md:px-5 md:py-4">
        <dt className="text-[0.875rem] text-soft">
          {i.href ? (
            <Link href={i.href} className="after:absolute after:inset-0 hover:underline">
              {i.label}
            </Link>
          ) : (
            i.label
          )}
        </dt>
        <dd className={`title num mt-0.5 text-[1.25rem] leading-snug ${i.bad ? "text-bad" : ""}`}>{i.value}</dd>
        {i.note && <dd className="mt-0.5 text-[0.8125rem] text-soft">{i.note}</dd>}
      </div>
    ))}
  </dl>
);
/** The steps something has been through, oldest first. */
export const Steps = ({
  items,
}: {
  items: { title: ReactNode; note?: ReactNode; at?: string; state: "done" | "now" | "later" | "stopped" }[];
}) => (
  <ol>
    {items.map((i, k) => (
      <li key={k} className="relative flex gap-3 pb-4 last:pb-0">
        {k < items.length - 1 && (
          <span aria-hidden className={`absolute bottom-0 left-[6.5px] top-5 w-px ${i.state === "done" ? "bg-brand" : "bg-[#cdd1db]"}`} />
        )}
        <span
          aria-hidden
          className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2 ${i.state === "done" ? "border-brand bg-brand" : i.state === "now" ? "border-brand bg-white" : i.state === "stopped" ? "border-bad bg-bad" : "border-[#cdd1db] bg-white"}`}
        />
        <div className="min-w-0">
          <p className={i.state === "later" ? "text-soft" : "font-medium"}>
            {i.title}
            {i.state === "now" && <span className="sr-only"> (current step)</span>}
          </p>
          {(i.note || i.at) && (
            <p className="text-[0.875rem] text-soft">
              {i.note}
              {i.note && i.at && ", "}
              {i.at}
            </p>
          )}
        </div>
      </li>
    ))}
  </ol>
);
/** Splits a long list into pages. The page number lives in the address. */
export function pageOf(total: number, q: Record<string, string | undefined>, size = 25) {
  const pages = Math.max(Math.ceil(total / size), 1),
    page = Math.min(Math.max(Math.floor(Number(q.page)) || 1, 1), pages);
  return { page, pages, total, size };
}
export function paged<T>(rows: T[], q: Record<string, string | undefined>, size = 25) {
  const at = pageOf(rows.length, q, size);
  return { ...at, rows: rows.slice((at.page - 1) * size, at.page * size) };
}
export function Pager({
  at,
  path,
  q,
}: {
  at: { page: number; pages: number; total: number; size: number };
  path: string;
  q: Record<string, string | undefined>;
}) {
  if (at.pages < 2) return null;
  const to = (page: number) => {
    const p = new URLSearchParams(Object.entries(q).filter((x): x is [string, string] => !!x[1]));
    p.set("page", String(page));
    return `${path}?${p}`;
  };
  const from = (at.page - 1) * at.size + 1;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 md:px-5">
      <p className="num text-soft">
        {from} to {Math.min(from + at.size - 1, at.total)} of {at.total}
      </p>
      <div className="flex gap-2">
        {at.page > 1 ? (
          <Link href={to(at.page - 1)} className="btn btn-line btn-small">
            <ChevronLeft size={16} aria-hidden />
            Previous
          </Link>
        ) : null}
        {at.page < at.pages ? (
          <Link href={to(at.page + 1)} className="btn btn-line btn-small">
            Next
            <ChevronRight size={16} aria-hidden />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
/** Plain text with blank lines between paragraphs and "- " for lists. */
export function Prose({ text }: { text: string }) {
  return (
    <div className="max-w-[68ch] space-y-4">
      {text
        .split(/\n\s*\n/)
        .filter((x) => x.trim())
        .map((p, i) => {
          const lines = p.split("\n");
          if (lines.every((l) => l.startsWith("- ")))
            return (
              <ul key={i} className="list-disc space-y-1 pl-5">
                {lines.map((l, j) => (
                  <li key={j}>{l.slice(2)}</li>
                ))}
              </ul>
            );
          if (p.startsWith("# "))
            return (
              <h2 key={i} className="title pt-3 text-lg">
                {p.slice(2)}
              </h2>
            );
          return (
            <p key={i} className="whitespace-pre-line">
              {p}
            </p>
          );
        })}
    </div>
  );
}
/** Grey shapes in place of the content while a page loads. */
export const Loading = () => (
  <div role="status" aria-label="Loading">
    <div className="bone mb-2 h-7 w-48" />
    <div className="bone mb-6 h-4 w-72 max-w-full" />
    <div className="panel mb-5 grid grid-cols-2 gap-6 p-5 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i}>
          <div className="bone mb-2 h-3.5 w-24" />
          <div className="bone h-6 w-28" />
        </div>
      ))}
    </div>
    <div className="panel rows">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="bone h-9 w-9 !rounded-full" />
          <div className="bone h-4 flex-1" />
          <div className="bone h-4 w-20" />
        </div>
      ))}
    </div>
  </div>
);
