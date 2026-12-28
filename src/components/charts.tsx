"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { soft } from "@/lib/colors";
import { count, rupees, rupeesShort } from "@/lib/format";

/* Three light colours, checked against each other for colour blindness, always given out in this order. They are pale on
   purpose, so every chart also says its figures in words: in the legend, on hover and in a table for screen readers. */
const HUES = ["#B09AE6", "#66CDAC", "#F4AE8D"];
const fade = (c: string, to = "180deg") => `linear-gradient(${to}, ${c}, color-mix(in srgb, ${c} 52%, #fff))`;
export type Series = { name: string; values: number[] };
const nice = (top: number) => {
  const step = [1, 2, 2.5, 5, 10].map((k) => k * 10 ** Math.floor(Math.log10(top / 3 || 1))).find((k) => top / k <= 4) ?? top;
  return { step, max: Math.max(Math.ceil(top / step), 1) * step };
};
/** Values over time, as columns or as lines. Hover, tap or tab along to read exact figures; a table with the same numbers is there for screen readers. */
export function Trend({
  labels,
  series,
  money,
  kind = "bar",
  label,
  height = 220,
}: {
  labels: string[];
  series: Series[];
  money?: boolean;
  kind?: "bar" | "line";
  label: string;
  height?: number;
}) {
  const [at, setAt] = useState<number | null>(null),
    id = useId().replace(/\W/g, "");
  const full = (n: number) => (money ? rupees(n) : n.toLocaleString("en-IN")),
    short = (n: number) => (money ? rupeesShort(n) : count(n));
  const biggest = Math.max(...series.flatMap((s) => s.values), money ? 100 : 1),
    { step, max } = nice(money ? biggest : Math.max(biggest, 4));
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step),
    n = labels.length;
  const every = Math.ceil(n / 12),
    x = (i: number) => ((i + 0.5) / n) * 100,
    y = (v: number) => (1 - v / max) * 100;
  return (
    <figure aria-label={label} className="@container min-w-0">
      {series.length > 1 && <Legend items={series.map((s, i) => [s.name, HUES[i]])} line={kind === "line"} />}
      <div className="relative ml-11" style={{ height }} onMouseLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <div
            key={t}
            className={`absolute inset-x-0 border-t ${t ? "border-line" : "border-[#d5d0e2]"}`}
            style={{ bottom: `${(t / max) * 100}%` }}
          >
            <span className="num absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-xs text-soft">{short(t)}</span>
          </div>
        ))}
        {at !== null && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 border-l border-[#cbc3dd]" style={{ left: `${x(at)}%` }} />
        )}
        {kind === "line" && (
          <>
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            >
              <defs>
                {series.map((s, i) => (
                  <linearGradient key={s.name} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={HUES[i]} stopOpacity="0.28" />
                    <stop offset="1" stopColor={HUES[i]} stopOpacity="0" />
                  </linearGradient>
                ))}
              </defs>
              {series.map((s, i) => (
                <polygon
                  key={s.name}
                  points={`${x(0)},100 ${s.values.map((v, k) => `${x(k)},${y(v)}`).join(" ")} ${x(n - 1)},100`}
                  fill={`url(#${id}${i})`}
                />
              ))}
              {series.map((s, i) => (
                <polyline
                  key={s.name}
                  points={s.values.map((v, k) => `${x(k)},${y(v)}`).join(" ")}
                  fill="none"
                  stroke={HUES[i]}
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
            </svg>
            {series.map((s, i) =>
              s.values.map(
                (v, k) =>
                  (at === k || (at === null && k === n - 1)) && (
                    <span
                      key={`${s.name}${k}`}
                      aria-hidden
                      className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
                      style={{ left: `${x(k)}%`, top: `${y(v)}%`, background: HUES[i] }}
                    />
                  ),
              ),
            )}
          </>
        )}
        <div className="absolute inset-0 flex">
          {labels.map((l, k) => (
            <button
              key={k}
              type="button"
              aria-label={`${l}: ${series.map((s) => `${s.name} ${full(s.values[k])}`).join(", ")}`}
              className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center focus-visible:outline-offset-[-2px]"
              onMouseEnter={() => setAt(k)}
              onFocus={() => setAt(k)}
              onBlur={() => setAt(null)}
              onClick={() => setAt(k)}
            >
              {kind === "bar" && (
                <span aria-hidden className="flex h-full w-3/4 items-end justify-center gap-[2px]">
                  {series.map((s, i) => (
                    <span
                      key={s.name}
                      className="block max-w-6 flex-1 rounded-t-[6px]"
                      style={{
                        height: `${(s.values[k] / max) * 100}%`,
                        minHeight: s.values[k] ? 2 : 0,
                        background: fade(HUES[i]),
                        opacity: at === null || at === k ? 1 : 0.45,
                      }}
                    />
                  ))}
                </span>
              )}
            </button>
          ))}
        </div>
        {at !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 w-max o-tip rounded-lg bg-white px-3 py-2 text-[0.8125rem] shadow-[0_12px_32px_-10px_rgb(70_50_110/0.35)]"
            style={x(at) > 55 ? { right: `calc(${100 - x(at)}% + 10px)` } : { left: `calc(${x(at)}% + 10px)` }}
          >
            <p className="font-semibold">{labels[at]}</p>
            {series.map((s, i) => (
              <p key={s.name} className="flex items-center gap-2">
                <i aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: HUES[i] }} />
                {series.length > 1 && <span className="mr-3">{s.name}</span>}
                <b className="num ml-auto font-semibold">{full(s.values[at])}</b>
              </p>
            ))}
          </div>
        )}
      </div>
      {/* the newest label always shows; in a narrow box every second one makes room */}
      <div aria-hidden className="ml-11 mt-2 flex">
        {labels.map((l, k) => {
          const back = n - 1 - k;
          return (
            <span key={k} className="flex min-w-0 flex-1 justify-center whitespace-nowrap text-xs text-soft">
              {back % every === 0 && (
                <span className={n > 6 && every === 1 && back % 2 ? "@max-[22rem]:hidden" : ""}>{l.replace(/ \d\d$/, "")}</span>
              )}
            </span>
          );
        })}
      </div>
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th>Period</th>
              {series.map((s) => (
                <th key={s.name}>{s.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((l, k) => (
              <tr key={k}>
                <th>{l}</th>
                {series.map((s) => (
                  <td key={s.name}>{full(s.values[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
const Legend = ({ items, line }: { items: [string, string][]; line?: boolean }) => (
  <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-soft">
    {items.map(([name, color]) => (
      <li key={name} className="flex items-center gap-2">
        <i aria-hidden className={line ? "h-0.5 w-4 rounded-full" : "h-2.5 w-2.5 rounded-full"} style={{ background: color }} />
        {name}
      </li>
    ))}
  </ul>
);
/** How a total is made up: one bar in parts, and the same parts as a list you can open. */
export type Part = { name: string; value: number; color: string; href?: string; note?: string };
export function Split({ parts, money, bar = true }: { parts: Part[]; money?: boolean; bar?: boolean }) {
  const total = parts.reduce((a, p) => a + Math.max(p.value, 0), 0),
    show = (n: number) => (money ? rupees(n) : n.toLocaleString("en-IN"));
  return (
    <div>
      {bar && (
        <div aria-hidden className="o-bar flex h-2.5 gap-[3px]">
          {total > 0 &&
            parts
              .filter((p) => p.value > 0)
              .map((p) => (
                <span
                  key={p.name}
                  style={{ width: `${(p.value / total) * 100}%`, minWidth: 8, background: fade(soft(p.color), "90deg") }}
                />
              ))}
        </div>
      )}
      <ul className={bar ? "mt-2.5" : ""}>
        {parts.map((p) => {
          const inner = (
            <>
              <i aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: soft(p.color) }} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.note && <span className="text-[0.8125rem] text-soft">{p.note}</span>}
              <span className="num font-semibold">{show(p.value)}</span>
            </>
          );
          const cls = "-mx-2 flex min-h-9 items-center gap-2.5 rounded-md px-2";
          return (
            <li key={p.name}>
              {p.href ? (
                <Link href={p.href} className={`${cls} hover:bg-page`}>
                  {inner}
                </Link>
              ) : (
                <span className={cls}>{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
/** Compares things by one measure, longest first. */
export function HBars({
  rows,
  money,
  label,
}: {
  rows: { name: string; value: number; href?: string; note?: string }[];
  money?: boolean;
  label: string;
}) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul aria-label={label} className="space-y-3">
      {rows.map((r) => (
        <li key={`${r.name}${r.href}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              {r.href ? (
                <Link href={r.href} className="open">
                  {r.name}
                </Link>
              ) : (
                r.name
              )}
              {r.note && <span className="text-[0.8125rem] text-soft">{r.note}</span>}
            </span>
            <span className="num shrink-0 font-semibold">{money ? rupees(r.value) : r.value.toLocaleString("en-IN")}</span>
          </div>
          <div aria-hidden className="o-track">
            <span style={{ width: `${Math.max((r.value / top) * 100, r.value ? 2 : 0)}%`, background: fade(HUES[0], "90deg") }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
