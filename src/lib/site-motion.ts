import { animate, inView, stagger } from "motion";
import Lenis from "lenis";

/*
  All movement on the public website lives here, so it stays consistent. Motion does the reveals, Lenis the scrolling,
  and the browser's own view transitions (see site.css) the change from page to page.
  Pages arrive complete and visible. Only what is still below the screen is prepared for a reveal,
  so nothing waits for a script, and people who asked for less movement get none.
*/
const EASE = [0.22, 1, 0.36, 1] as const;
const LONG = 0.9,
  SHORT = 0.6;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Prepares every [data-r] element that is below the screen and plays it once when it arrives. */
export function reveals(root: ParentNode) {
  if (calm()) return () => {};
  const stops: (() => void)[] = [],
    fold = innerHeight * 0.96;
  root.querySelectorAll<HTMLElement>("[data-r]").forEach((el) => {
    if (el.getBoundingClientRect().top < fold) return;
    const kind = el.dataset.r;
    if (kind === "photo") {
      const inner = el.firstElementChild as HTMLElement | null;
      el.style.clipPath = "inset(100% 0% 0% 0%)";
      if (inner) inner.style.transform = "scale(1.12)";
      /* a fully clipped element never counts as seen, so its parent is watched instead */
      stops.push(
        inView(
          el.parentElement ?? el,
          () => {
            animate(el, { clipPath: ["inset(100% 0% 0% 0%)", "inset(0% 0% 0% 0%)"] }, { duration: LONG, ease: EASE }).then(() => {
              el.style.clipPath = "";
            });
            if (inner)
              animate(inner, { transform: ["scale(1.12)", "scale(1)"] }, { duration: LONG + 0.3, ease: EASE }).then(() => {
                inner.style.transform = "";
              });
          },
          { amount: 0.15 },
        ),
      );
      return;
    }
    const parts = kind === "group" ? ([...el.children] as HTMLElement[]) : [el];
    for (const p of parts) {
      p.style.opacity = "0";
      p.style.transform = "translateY(22px)";
    }
    stops.push(
      inView(
        el,
        () => {
          animate(
            parts,
            { opacity: [0, 1], transform: ["translateY(22px)", "translateY(0px)"] },
            { duration: SHORT, ease: EASE, delay: parts.length > 1 ? stagger(0.06) : 0 },
          ).then(() => {
            for (const p of parts) {
              p.style.opacity = "";
              p.style.transform = "";
            }
          });
        },
        { amount: 0.15 },
      ),
    );
  });
  return () => stops.forEach((f) => f());
}

/** The top bar, the phone menu, broken photos and smooth scrolling. Runs once for the whole visit. */
export function chrome() {
  const off = new AbortController(),
    on = { signal: off.signal },
    menu = () => document.getElementById("w-menu"),
    knob = () => document.querySelector<HTMLElement>("[data-menu]");
  const lenis =
    calm() || !matchMedia("(pointer: fine)").matches
      ? null
      : new Lenis({ autoRaf: true, lerp: 0.12, stopInertiaOnNavigate: true, anchors: { offset: -90 } });
  const set = (open: boolean) => {
    const m = menu(),
      k = knob();
    if (!m || !k || k.getAttribute("aria-expanded") === String(open)) return;
    k.setAttribute("aria-expanded", String(open));
    k.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.documentElement.classList.toggle("w-locked", open);
    open ? lenis?.stop() : lenis?.start();
    m.inert = !open;
    m.dataset.open = String(open);
    if (open && !calm())
      animate(
        m.querySelectorAll("li"),
        { opacity: [0, 1], transform: ["translateY(18px)", "translateY(0px)"] },
        { duration: SHORT, ease: EASE, delay: stagger(0.04, { startDelay: 0.12 }) },
      );
  };
  document.addEventListener(
    "click",
    (e) => {
      const at = e.target as Element;
      if (at.closest?.("[data-menu]")) set(knob()?.getAttribute("aria-expanded") !== "true");
      else if (at.closest?.("#w-menu a")) set(false);
    },
    on,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && knob()?.getAttribute("aria-expanded") === "true") {
        set(false);
        knob()?.focus();
      }
    },
    on,
  );
  matchMedia("(min-width: 1220px)").addEventListener(
    "change",
    (e) => {
      if (e.matches) set(false);
    },
    on,
  );
  const top = () => {
    const h = document.querySelector<HTMLElement>(".w-top");
    if (h) h.dataset.stuck = String(scrollY > 12);
  };
  addEventListener("scroll", top, { ...on, passive: true });
  top();
  /* photos and cards lean a little towards the pointer, so their depth can be felt */
  let held: HTMLElement | null = null;
  const lean = (el: HTMLElement | null, x = 0, y = 0) => {
    el?.style.setProperty("--ry", `${x}deg`);
    el?.style.setProperty("--rx", `${y}deg`);
  };
  if (!calm() && matchMedia("(pointer: fine)").matches)
    document.addEventListener(
      "pointermove",
      (e) => {
        const host = (e.target as Element).closest?.<HTMLElement>(
            ".s-pic, .w-person, .w-plate, .w-profile-photo, .w-about-photo, .w-brands li, .s-stage .s-peek",
          ),
          el = host && (host.querySelector<HTMLElement>(":scope > .w-person-photo, :scope > .w-shot, :scope > div") ?? host);
        const at = host?.matches(".s-pic, .w-about-photo, .w-brands li") ? host : (el ?? null);
        if (held && held !== at) lean(held);
        held = at;
        if (!at) return;
        const r = at.getBoundingClientRect();
        lean(
          at,
          Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)) * 6,
          Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)) * -5,
        );
      },
      { ...on, passive: true },
    );
  /* a photo that cannot be loaded makes room for the coloured block behind it */
  document.addEventListener(
    "error",
    (e) => {
      const i = e.target as HTMLElement;
      if (i.matches?.(".w-shot img[data-real]")) i.remove();
    },
    { ...on, capture: true },
  );
  return {
    stop: () => {
      off.abort();
      set(false);
      lenis?.destroy();
    },
    moved: () => {
      set(false);
      lenis?.reset();
    },
  };
}
