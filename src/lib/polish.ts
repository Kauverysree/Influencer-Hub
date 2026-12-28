/* Three small things a browser draws in its own plain way, drawn in our style instead: the calendar of a date field, the
   hint on a button that only has an icon, and the note on a field that was left empty. Plain code without React, started
   once per page by <Polish />. */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const make = (tag: string, cls: string, text = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const two = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m, d));
  return `${x.getUTCFullYear()}-${two(x.getUTCMonth() + 1)}-${two(x.getUTCDate())}`;
};
const read = (v: string) => {
  const [y, m, d] = v.split("-").map(Number);
  return { y, m: m - 1, d };
};
/** 2026-12-26 as "26 Dec 2026". */
export const sayDate = (v: string) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(v)) return "";
  const { y, m, d } = read(v);
  return `${d} ${MONTHS[m].slice(0, 3)} ${y}`;
};

/** Puts a small window under a field, or above it when there is no room below. */
function place(box: HTMLElement, at: Element, gap = 8, middle = false) {
  const r = at.getBoundingClientRect(),
    w = box.offsetWidth,
    h = box.offsetHeight,
    W = document.documentElement.clientWidth,
    H = innerHeight;
  const up = r.bottom + gap + h > H - 8 && r.top - gap - h > 8;
  const left = Math.max(8, Math.min(middle ? r.left + r.width / 2 - w / 2 : r.left, W - w - 8));
  box.style.left = `${left}px`;
  box.style.top = `${Math.max(8, up ? r.top - gap - h : Math.min(r.bottom + gap, H - h - 8))}px`;
  box.dataset.up = String(up);
}

/* ---------- Calendar ---------- */
let shut: (() => void) | null = null;
function openCalendar(field: HTMLElement) {
  const input = field.querySelector<HTMLInputElement>("input[type=date]"),
    button = field.querySelector<HTMLElement>("button");
  if (!input || input.disabled) return;
  shut?.();
  const n = new Date(),
    now = iso(n.getFullYear(), n.getMonth(), n.getDate());
  const inside = (v: string) => (!input.min || v >= input.min) && (!input.max || v <= input.max);
  let { y, m } = read(input.value || now),
    focus = input.value || now,
    months = false;
  const box = make("div", "o-cal");
  box.setAttribute("popover", "auto");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Choose a date");
  const knob = (label: string, by: number) => {
    const b = make("button", "o-cal-step");
    b.setAttribute("type", "button");
    b.setAttribute("aria-label", label);
    b.dataset.by = String(by);
    return b;
  };
  const top = make("div", "o-cal-top"),
    name = make("button", "o-cal-name"),
    back = knob("Earlier", -1),
    next = knob("Later", 1),
    body = make("div", ""),
    foot = make("div", "o-cal-foot");
  name.setAttribute("type", "button");
  name.setAttribute("aria-live", "polite");
  top.append(name, back, next);
  const link = (text: string, run: () => void) => {
    const b = make("button", "o-cal-link", text);
    b.setAttribute("type", "button");
    b.addEventListener("click", run);
    return b;
  };
  const choose = (v: string) => {
    /* the browser's own setter, so React notices the change */
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close();
    button?.focus({ preventScroll: true });
  };
  foot.append(
    link("Clear", () => choose("")),
    link("Today", () => choose(now)),
  );
  if (input.required) foot.firstElementChild!.remove();
  if (!inside(now)) foot.lastElementChild?.remove();
  function draw(way = 0, move = false) {
    name.replaceChildren(...(months ? [make("em", "", String(y))] : [document.createTextNode(`${MONTHS[m]} `), make("em", "", String(y))]));
    name.setAttribute("aria-label", months ? `${y}. Back to the days` : `${MONTHS[m]} ${y}. Choose another month`);
    const grid = make("div", months ? "o-cal-months" : "o-cal-days");
    if (way) grid.dataset.way = way > 0 ? "on" : "back";
    if (months)
      MONTHS.forEach((x, i) => {
        const b = make("button", "", x.slice(0, 3));
        b.setAttribute("type", "button");
        b.setAttribute("aria-label", `${x} ${y}`);
        if (i === m) b.setAttribute("aria-pressed", "true");
        b.addEventListener("click", () => {
          m = i;
          months = false;
          const d = Math.min(read(focus).d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
          focus = iso(y, m, d);
          draw(1, true);
        });
        grid.append(b);
      });
    else {
      ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].forEach((x) => {
        const s = make("span", "", x);
        s.setAttribute("aria-hidden", "true");
        grid.append(s);
      });
      const first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
      for (let i = 0; i < 42; i++) {
        const v = iso(y, m, i - first + 1),
          at = read(v),
          b = make("button", "", String(at.d)) as HTMLButtonElement;
        b.type = "button";
        b.dataset.day = v;
        b.tabIndex = v === focus ? 0 : -1;
        b.disabled = !inside(v);
        b.setAttribute("aria-label", `${at.d} ${MONTHS[at.m]} ${at.y}`);
        if (at.m !== m) b.dataset.other = "";
        if (v === now) b.setAttribute("aria-current", "date");
        if (v === input!.value) b.setAttribute("aria-pressed", "true");
        b.addEventListener("click", () => choose(v));
        grid.append(b);
      }
    }
    body.replaceChildren(grid);
    if (move) (grid.querySelector<HTMLElement>(months ? "[aria-pressed]" : `[data-day="${focus}"]`) ?? name).focus({ preventScroll: true });
  }
  const step = (by: number) => {
    if (months) y += by;
    else {
      const x = new Date(Date.UTC(y, m + by, 1));
      y = x.getUTCFullYear();
      m = x.getUTCMonth();
      focus = iso(y, m, 1);
    }
    draw(by);
  };
  back.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  name.addEventListener("click", () => {
    months = !months;
    draw(1);
  });
  box.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key],
      day = (e.target as HTMLElement).dataset.day;
    if (day && (by || e.key === "PageUp" || e.key === "PageDown")) {
      e.preventDefault();
      const a = read(day),
        to = by ? iso(a.y, a.m, a.d + by) : iso(a.y, a.m + (e.key === "PageUp" ? -1 : 1), a.d);
      if (!inside(to)) return;
      const t = read(to),
        way = (t.y - y) * 12 + t.m - m;
      focus = to;
      y = t.y;
      m = t.m;
      draw(way, true);
    }
  });
  const follow = () => place(box, field);
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    shut = null;
    removeEventListener("scroll", follow, true);
    removeEventListener("resize", follow);
    field.removeAttribute("data-open");
    try {
      box.hidePopover();
    } catch {
      /* already hidden */
    }
    setTimeout(() => box.remove(), 260);
  };
  box.addEventListener("toggle", (e) => (e as ToggleEvent).newState === "closed" && close());
  box.append(top, body, foot);
  draw();
  (field.closest("dialog") ?? document.body).append(box);
  shut = close;
  field.setAttribute("data-open", "");
  box.showPopover();
  follow();
  addEventListener("scroll", follow, true);
  addEventListener("resize", follow);
  box.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus({ preventScroll: true });
}

/* ---------- Hints and notes on a field ---------- */
let hint: HTMLElement | null = null,
  over: Element | null = null,
  wait = 0,
  away = 0;
function tell(at: Element, text: string, bad = false) {
  if (!hint) {
    hint = make("div", "o-hint");
    hint.setAttribute("popover", "manual");
  }
  if (!hint.isConnected) document.body.append(hint);
  clearTimeout(away);
  hint.textContent = text;
  hint.toggleAttribute("data-bad", bad);
  bad ? hint.setAttribute("role", "alert") : hint.removeAttribute("role");
  try {
    hint.hidePopover();
    hint.showPopover();
  } catch {
    /* not possible in this browser */
  }
  place(hint, at, 8, !bad);
  over = at;
  if (bad) away = window.setTimeout(quiet, 5000);
}
function quiet() {
  clearTimeout(wait);
  over = null;
  if (hint?.matches(":popover-open")) hint.hidePopover();
}

export function startPolish() {
  const stop = new AbortController(),
    on = (type: string, run: (e: any) => void, capture = false) => document.addEventListener(type, run, { signal: stop.signal, capture });
  on("click", (e) => {
    const b = (e.target as Element).closest?.(".o-date > button");
    if (b) {
      const f = b.parentElement!;
      if (f.hasAttribute("data-open")) shut?.();
      else openCalendar(f);
    }
  });
  const look = (e: Event, delay: number) => {
    const t = (e.target as Element).closest?.("[title], [data-hint]");
    if (t === over && t) return;
    if (over && !hint?.hasAttribute("data-bad")) quiet();
    clearTimeout(wait);
    if (!t) return;
    const own = t.getAttribute("title");
    if (own) {
      t.setAttribute("data-hint", own);
      t.removeAttribute("title");
      if (!t.hasAttribute("aria-label") && !t.textContent?.trim()) t.setAttribute("aria-label", own);
    }
    const text = t.getAttribute("data-hint");
    if (text) wait = window.setTimeout(() => t.isConnected && tell(t, text), delay);
  };
  on("pointerover", (e) => e.pointerType === "mouse" && look(e, 350));
  on("focusin", (e) => (e.target as Element).matches?.(":focus-visible") && look(e, 0));
  on("pointerdown", () => quiet());
  on("keydown", (e) => e.key === "Escape" && quiet());
  on("scroll", () => over && quiet(), true);
  on("input", () => hint?.hasAttribute("data-bad") && quiet());
  on(
    "invalid",
    (e) => {
      const f = e.target as HTMLInputElement,
        v = f.validity;
      e.preventDefault();
      if (f.form?.querySelector(":invalid:not(fieldset)") !== f) return;
      f.focus();
      tell(
        f,
        v.valueMissing
          ? "Please fill this in."
          : v.typeMismatch && f.type === "email"
            ? "Type the full email address, like name@example.com."
            : v.tooShort
              ? `Type at least ${f.minLength} letters.`
              : f.validationMessage,
        true,
      );
    },
    true,
  );
  return () => {
    stop.abort();
    shut?.();
    quiet();
  };
}
