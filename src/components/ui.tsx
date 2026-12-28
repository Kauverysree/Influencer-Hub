"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Copy, Search, X } from "lucide-react";
import type { Result } from "@/lib/action";
import { DateInput, useLeave } from "./polish";

/* ---------- Short messages at the bottom of the screen ---------- */
type Toast = { id: number; text: string; bad?: boolean; leave?: boolean };
const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastContext);
/** Shows something important in a window that stays open even when the page behind it changes. */
const RevealContext = createContext<(title: string, body: ReactNode) => void>(() => {});
export const useReveal = () => useContext(RevealContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]),
    [shown, setShown] = useState<{ title: string; body: ReactNode } | null>(null);
  const [kept] = useLeave(shown, 300);
  const reveal = useCallback((title: string, body: ReactNode) => setShown({ title, body }), []);
  /* a message fades first and is removed a moment later */
  const drop = useCallback((id: number) => {
    setList((l) => l.map((x) => (x.id === id ? { ...x, leave: true } : x)));
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 220);
  }, []);
  const add = useCallback(
    (text: string, bad = false) => {
      const id = Date.now() + Math.random();
      setList((l) => [...l.slice(-2), { id, text, bad }]);
      setTimeout(() => drop(id), bad ? 7000 : 3800);
    },
    [drop],
  );
  return (
    <ToastContext.Provider value={add}>
      <RevealContext.Provider value={reveal}>{children}</RevealContext.Provider>
      <Dialog open={!!shown} onClose={() => setShown(null)} title={kept?.title ?? ""}>
        {kept?.body}
      </Dialog>
      <div
        popover="manual"
        ref={(el) => {
          if (!el) return;
          if (list.length) {
            try {
              if (!el.matches(":popover-open") || el.dataset.at !== String(list.at(-1)!.id)) {
                el.hidePopover();
                el.showPopover();
                el.dataset.at = String(list.at(-1)!.id);
              }
            } catch {
              /* old browser */
            }
          } else if (el.matches(":popover-open")) el.hidePopover();
        }}
        className="no-print pointer-events-none fixed inset-x-0 bottom-20 top-auto m-0 mx-auto w-fit max-w-[92vw] space-y-2 border-0 bg-transparent p-1 md:bottom-6"
        aria-live="polite"
      >
        {list.map((x) => (
          <div
            key={x.id}
            role={x.bad ? "alert" : "status"}
            data-leave={x.leave || undefined}
            className={`o-toast pointer-events-auto flex items-start gap-2 rounded-2xl px-4 py-2.5 shadow-[0_16px_40px_-14px_rgb(70_50_110/0.45)] ${x.bad ? "bg-[#fdeaf0] text-bad" : "bg-white text-ink"}`}
          >
            <span className="max-w-prose">{x.text}</span>
            <button aria-label="Close message" className="-mr-1 p-0.5" onClick={() => drop(x.id)}>
              <X size={18} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Runs a server action, shows what happened, and moves on if needed. */
export function useAct() {
  const [pending, start] = useTransition();
  const toast = useToast(),
    router = useRouter();
  const act = useCallback(
    <T,>(work: () => Promise<Result<T>>, onOk?: (r: { data?: T; message?: string }) => void) => {
      start(async () => {
        let r: Result<T>;
        try {
          r = await work();
        } catch {
          r = { ok: false, error: "No connection. Check your internet and try again." };
        }
        if (!r.ok) return toast(r.error, true);
        if (r.message) toast(r.message);
        onOk?.(r);
        if (r.go) router.push(r.go);
        else router.refresh();
      });
    },
    [router, toast],
  );
  return [pending, act] as const;
}

/* ---------- Pop-up window ---------- */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId(),
    [shown] = useLeave(open, 260);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== ref.current) e.stopPropagation();
      }}
      className={`${wide ? "md:w-[46rem]" : "md:w-[32rem]"} w-full rounded-t-xl bg-white shadow-[0_24px_64px_-24px_rgb(23_24_38/0.55)] max-md:mb-0 md:rounded-xl`}
    >
      {shown && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
            <h2 id={id} className="title text-[1.0625rem]">
              {title}
            </h2>
            <button type="button" aria-label="Close" onClick={onClose} className="btn btn-text btn-icon -mr-2 !text-soft">
              <X size={20} />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
export function DialogButton({
  label,
  title,
  children,
  className = "btn btn-line",
  wide,
  ariaLabel,
}: {
  label: ReactNode;
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
  wide?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={className} aria-label={ariaLabel} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Dialog open={open} onClose={close} title={title} wide={wide}>
        <CloseContext.Provider value={close}>{typeof children === "function" ? children(close) : children}</CloseContext.Provider>
      </Dialog>
    </>
  );
}
export const CloseContext = createContext<(() => void) | null>(null);

/* ---------- Buttons that do something straight away ---------- */
export function ActButton({
  action,
  children,
  className = "btn btn-line",
  confirm,
  confirmLabel,
  title,
  ariaLabel,
  calm,
}: {
  action: () => Promise<Result<any>>;
  children: ReactNode;
  className?: string;
  confirm?: string;
  confirmLabel?: string;
  title?: string;
  ariaLabel?: string;
  /** nothing is lost, so the button is not red */ calm?: boolean;
}) {
  const [pending, act] = useAct();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        aria-label={ariaLabel}
        title={ariaLabel}
        onClick={() => (confirm ? setAsking(true) : act(action))}
      >
        {children}
      </button>
      {confirm && (
        <Dialog open={asking} onClose={() => setAsking(false)} title={title ?? "Are you sure?"}>
          <p className="mb-6">{confirm}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-line" onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${calm ? "btn-main" : "btn-bad"}`}
              disabled={pending}
              onClick={() => act(action, () => setAsking(false))}
            >
              {confirmLabel ?? "Delete"}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
export function SwitchBox({
  on,
  onChange,
  label,
  disabled,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors ${on ? "border-brand bg-brand" : "border-field bg-white"}`}
    >
      <span className={`h-4 w-4 rounded-full transition-transform ${on ? "translate-x-[19px] bg-white" : "translate-x-[3px] bg-field"}`} />
    </button>
  );
}
/** An on/off switch that saves by itself. */
export function Switch({ on, action, label }: { on: boolean; action: (v: boolean) => Promise<Result<any>>; label: string }) {
  const [now, setNow] = useState(on);
  const [pending, act] = useAct();
  useEffect(() => setNow(on), [on]);
  return (
    <SwitchBox
      on={now}
      label={label}
      disabled={pending}
      onChange={(v) => {
        setNow(v);
        act(async () => {
          const r = await action(v);
          if (!r.ok) setNow(!v);
          return r;
        });
      }}
    />
  );
}
export function CopyButton({
  text,
  children = "Copy",
  className = "btn btn-line btn-small",
}: {
  text: string;
  children?: ReactNode;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const full = text.startsWith("/") ? location.origin + text : text;
        try {
          await navigator.clipboard.writeText(full);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          toast(full);
        }
      }}
    >
      {done ? <Check size={17} /> : <Copy size={17} />}
      {done ? "Copied" : children}
    </button>
  );
}

/* ---------- Search and filters that live in the page address ---------- */
type Pick = {
  name: string;
  label: string;
  options: { value: string | number; label: string }[];
  /** the choice that is used when nothing is picked */ first?: string;
};
export function Filters({
  search,
  selects = [],
  dates,
  about = "This list",
}: {
  search?: string;
  selects?: Pick[];
  dates?: boolean;
  /** what it filters, read out by screen readers */ about?: string;
}) {
  const router = useRouter(),
    path = usePathname(),
    params = useSearchParams();
  const [text, setText] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const set = (changes: Record<string, string>) => {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k);
    p.delete("page");
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  };
  const names = ["q", "from", "to", ...selects.map((s) => s.name)],
    active = names.some((n) => params.get(n));
  const custom = dates && params.get("range") === "custom";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label={about}>
      {search && (
        <label className="relative min-w-52 flex-1 max-md:basis-full md:max-w-sm">
          <span className="sr-only">{search}</span>
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input
            type="search"
            value={text}
            placeholder={search}
            className="input !pl-9"
            onChange={(e) => {
              setText(e.target.value);
              if (timer.current) clearTimeout(timer.current);
              const v = e.target.value.trim();
              timer.current = setTimeout(() => set({ q: v }), 300);
            }}
          />
        </label>
      )}
      {selects.map((s) => (
        <select
          key={s.name}
          name={s.name}
          aria-label={s.label}
          className="input w-auto min-w-fit max-md:flex-1"
          value={params.get(s.name) ?? ""}
          onChange={(e) => set({ [s.name]: e.target.value, ...(s.name === "range" ? { from: "", to: "" } : {}) })}
        >
          <option value="">{s.first ?? s.label}</option>
          {s.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
      {custom &&
        (["from", "to"] as const).map((n) => (
          <label
            key={n}
            className="flex items-center gap-2 text-soft max-md:basis-full max-md:[&>.o-date]:flex-1 max-md:[&>.o-date]:w-auto"
          >
            {n === "from" ? "From" : "To"}
            <DateInput className="o-date-short" value={params.get(n) ?? ""} onChange={(e) => set({ [n]: e.target.value })} />
          </label>
        ))}
      {active && (
        <button
          type="button"
          className="btn btn-text"
          onClick={() => {
            setText("");
            const p = new URLSearchParams(location.search);
            names.forEach((n) => p.delete(n));
            p.delete("page");
            router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
          }}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
