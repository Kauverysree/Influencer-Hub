"use client";
import { useState, type ReactNode } from "react";

/** Buttons that each show their own part. Every part is in the page from the start, so nothing has to load. */
export function Tabs({
  label,
  tabs,
  start = 0,
  className = "",
  children,
}: {
  label: string;
  tabs: { id: string; name: ReactNode }[];
  start?: number;
  className?: string;
  children: ReactNode;
}) {
  const [now, setNow] = useState(tabs[start].id);
  return (
    <div className={className} data-tabs={now} data-first="">
      <div role="group" aria-label={label} className="s-tabs" data-lenis-prevent-touch>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            data-tab={t.id}
            aria-pressed={now === t.id}
            onClick={(e) => {
              setNow(t.id);
              e.currentTarget.closest("[data-first]")?.removeAttribute("data-first");
            }}
          >
            {t.name}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
