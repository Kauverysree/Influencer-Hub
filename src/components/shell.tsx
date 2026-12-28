"use client";
import { useLeave } from "./polish";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./office.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  Banknote,
  Bell,
  Blocks,
  Building2,
  ChartColumn,
  ClipboardList,
  ExternalLink,
  FileText,
  Globe,
  House,
  Images,
  Inbox,
  KeyRound,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  MessagesSquare,
  MessageCircle,
  MonitorX,
  Phone,
  ReceiptIndianRupee,
  Search,
  Settings,
  Smartphone,
  Trash2,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { readNotifications } from "@/actions/account";
import { signOut, signOutAll } from "@/actions/account";
import { Avatar, Logo } from "./avatar";
import { ActButton, useAct } from "./ui";

const ICONS = {
  home: House,
  people: Users,
  brand: Building2,
  inbox: Inbox,
  list: ListChecks,
  campaign: Megaphone,
  money: Banknote,
  wallet: Wallet,
  bill: ReceiptIndianRupee,
  chart: ChartColumn,
  master: Blocks,
  fields: ClipboardList,
  chat: MessagesSquare,
  message: MessageCircle,
  globe: Globe,
  settings: Settings,
  users: UserRound,
  activity: Activity,
  bin: Trash2,
  page: FileText,
  work: Images,
  search: Search,
};
export type NavItem = {
  href: string;
  label: string;
  /** a shorter word for the bar on a phone */ short?: string;
  icon: keyof typeof ICONS;
  group?: string;
  count?: number;
  main?: boolean;
};
type Note = { id: number; title: string; link: string; read: boolean; at: string };
type Person = { name: string; role: string; photo?: string | null; square?: boolean; office: boolean };

export function Shell({
  nav,
  business,
  logo,
  me,
  notes,
  children,
  site,
  search,
  help,
}: {
  nav: NavItem[];
  business: string;
  logo: string | null;
  me: Person;
  notes: Note[];
  children: ReactNode;
  site?: boolean;
  search?: boolean;
  help?: { phone: string; messages?: string };
}) {
  const path = usePathname(),
    router = useRouter(),
    [, act] = useAct(),
    root = nav[0].href;
  const [open, setOpen] = useState<"" | "drawer" | "bell" | "me">("");
  const [shown, leaving] = useLeave(open),
    leave = leaving || undefined;
  const shut = () => setOpen(""),
    unread = notes.filter((n) => !n.read).length;
  const isOn = (href: string) => (href === root ? path === root : path === href || path.startsWith(`${href}/`));
  const groups = [...new Set(nav.map((n) => n.group ?? ""))];
  useEffect(shut, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && shut();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  /* coming back to this tab after a while shows the latest state */
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    const look = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current > 45e3 && !document.querySelector("dialog[open]")) {
        last.current = Date.now();
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [router]);

  const face = (size: number) =>
    me.square ? <Logo name={me.name} logo={me.photo} size={size} /> : <Avatar name={me.name} photo={me.photo} size={size} />;
  const mark = (
    <Link href={root} className="title min-w-0 truncate text-[1.0625rem]">
      {logo ? <img src={logo} alt={business} className="h-8 w-auto max-w-40 object-contain" /> : business}
    </Link>
  );
  const menu = (label: string) => (
    <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label={label}>
      {groups.map((g) => (
        <div key={g} className="mb-4">
          {g && <p className="px-2.5 pb-1 text-[0.8125rem] text-soft">{g}</p>}
          {nav
            .filter((n) => (n.group ?? "") === g)
            .map((n) => {
              const Icon = ICONS[n.icon],
                on = isOn(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 max-xl:min-h-11 ${on ? "bg-tint font-semibold text-brand-ink" : "text-ink hover:bg-[#eff0f5]"}`}
                >
                  <Icon size={18} strokeWidth={on ? 2.1 : 1.8} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{n.label}</span>
                  {n.count ? (
                    <span className="num grid h-5 min-w-5 place-items-center rounded-md bg-brand px-1.5 text-xs font-semibold text-on-brand">
                      {n.count > 99 ? "99+" : n.count}
                    </span>
                  ) : null}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
  const line = "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-page";
  const account = (
    <>
      {site && (
        <a href="/" target="_blank" className={line}>
          <ExternalLink size={17} aria-hidden />
          Open the website
        </a>
      )}
      <Link href="/change-password" className={line}>
        <KeyRound size={17} aria-hidden />
        Change password
      </Link>
      {me.office && (
        <Link href="/phone-code" className={line}>
          <Smartphone size={17} aria-hidden />
          Phone code
        </Link>
      )}
      <ActButton
        calm
        className={line}
        title="Sign out everywhere?"
        confirm="Every phone and computer that uses this login is signed out, including this one."
        confirmLabel="Sign out everywhere"
        action={async () => {
          const r = await signOutAll();
          if (r.ok) location.href = "/login";
          return r;
        }}
      >
        <MonitorX size={17} aria-hidden />
        Sign out on all devices
      </ActButton>
      <button
        type="button"
        className={line}
        onClick={() =>
          act(async () => {
            await signOut();
            location.href = "/login";
            return { ok: true };
          })
        }
      >
        <LogOut size={17} aria-hidden />
        Sign out
      </button>
    </>
  );
  const pop =
    "o-menu absolute right-0 top-[calc(100%+6px)] z-40 rounded-xl border border-line bg-white p-1.5 shadow-[0_16px_40px_-16px_rgb(23_24_38/0.35)]";
  return (
    <div className="o-app min-h-dvh xl:pl-60">
      <a href="#main" className="btn btn-main sr-only focus:not-sr-only focus:!fixed focus:left-3 focus:top-3 focus:z-50">
        Skip to content
      </a>
      {shown && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close menu"
          data-leave={leave}
          className={`o-veil fixed inset-0 z-30 cursor-default ${leaving ? "pointer-events-none" : ""} ${shown === "drawer" ? "bg-[rgb(158_142_196/0.3)] xl:hidden" : ""}`}
          onClick={shut}
        />
      )}

      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-line bg-rail xl:flex">
        <div className="flex h-15 shrink-0 items-center px-5">{mark}</div>
        <div className="pt-2" />
        {menu("Main menu")}
      </aside>
      {shown === "drawer" && (
        <aside
          data-leave={leave}
          className="o-drawer no-print fixed inset-y-0 left-0 z-40 flex w-[17.5rem] max-w-[85vw] flex-col bg-rail shadow-[0_0_48px_-8px_rgb(23_24_38/0.4)] xl:hidden"
          aria-label="All pages"
        >
          <div className="flex h-15 shrink-0 items-center justify-between gap-2 pl-5 pr-2">
            {mark}
            <button type="button" aria-label="Close menu" className="btn btn-text btn-icon !text-ink" onClick={shut}>
              <X size={20} />
            </button>
          </div>
          {menu("All pages")}
          <div className="shrink-0 border-t border-line p-3">{account}</div>
        </aside>
      )}

      <header className={`no-print sticky top-0 border-b border-line bg-white ${shown && shown !== "drawer" ? "z-40" : "z-20"}`}>
        <div className="mx-auto flex h-15 max-w-[84rem] items-center gap-2 px-4 md:px-6 lg:px-8">
          <button
            type="button"
            aria-label="Open menu"
            className="btn btn-text btn-icon -ml-2 !text-ink xl:hidden"
            onClick={() => setOpen("drawer")}
          >
            <Menu size={21} />
          </button>
          <div className="min-w-0 flex-1 xl:hidden">{mark}</div>
          {search && (
            <form role="search" aria-label="Everything" action="/admin/search" className="relative hidden w-full max-w-md md:block">
              <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
              <input
                name="q"
                type="search"
                required
                minLength={2}
                aria-label="Search everything"
                placeholder="Search people, brands, campaigns or REQ-0012"
                className="input !border-transparent !bg-page !pl-9 hover:!border-line focus:!bg-white"
              />
            </form>
          )}
          {help && (
            <p className="hidden min-w-0 items-center gap-2 text-soft md:flex">
              {help.phone ? (
                <>
                  <Phone size={16} aria-hidden />
                  Questions? Call us on{" "}
                  <a className="link num" href={`tel:${help.phone}`}>
                    {help.phone}
                  </a>
                </>
              ) : help.messages ? (
                <>
                  <MessagesSquare size={16} aria-hidden />
                  Questions?{" "}
                  <Link className="link" href={help.messages}>
                    Write to us
                  </Link>
                </>
              ) : null}
            </p>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {search && (
              <Link href="/admin/search" aria-label="Search everything" className="btn btn-text btn-icon !text-ink md:hidden">
                <Search size={20} />
              </Link>
            )}
            <div className="relative">
              <button
                type="button"
                aria-label={unread ? `${unread} new notifications` : "Notifications"}
                aria-expanded={open === "bell"}
                className="btn btn-text btn-icon relative !text-ink"
                onClick={() => setOpen(open === "bell" ? "" : "bell")}
              >
                <Bell size={20} />
                {unread > 0 && (
                  <span className="num absolute right-0.5 top-0.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-bad px-1 text-[0.6875rem] font-semibold text-white ring-2 ring-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
              {shown === "bell" && (
                <div data-leave={leave} className={`${pop} w-[min(23rem,calc(100vw-2rem))] max-sm:-right-12`}>
                  <div className="flex min-h-10 items-center justify-between gap-2 pl-2.5">
                    <p className="font-semibold">Notifications</p>
                    {unread > 0 && (
                      <button type="button" className="btn btn-text btn-small" onClick={() => act(readNotifications)}>
                        Mark all as read
                      </button>
                    )}
                  </div>
                  <ul className="max-h-[60vh] overflow-y-auto">
                    {notes.map((n) => (
                      <li key={n.id}>
                        <Link
                          href={n.link || root}
                          onClick={shut}
                          className={`flex gap-2.5 rounded-lg px-2.5 py-2 hover:bg-page ${n.read ? "text-soft" : ""}`}
                        >
                          <i aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? "" : "bg-brand"}`} />
                          <span className="min-w-0">
                            <span className={n.read ? "" : "font-medium"}>{n.title}</span>
                            {!n.read && <span className="sr-only"> (new)</span>}
                            <span className="block text-[0.8125rem] text-soft">{n.at}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                    {!notes.length && (
                      <li className="px-4 py-8 text-center text-soft">
                        Nothing yet. News about requests, campaigns and payments shows up here.
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                aria-label={`My account, ${me.name} ${me.role}`}
                aria-expanded={open === "me"}
                className="flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 text-left hover:bg-page"
                onClick={() => setOpen(open === "me" ? "" : "me")}
              >
                {face(32)}
                <span className="max-xl:hidden">
                  <span className="block max-w-40 truncate text-[0.875rem] font-semibold leading-tight">{me.name}</span>
                  <span className="block text-[0.8125rem] leading-tight text-soft">{me.role}</span>
                </span>
              </button>
              {shown === "me" && (
                <div data-leave={leave} className={`${pop} w-64`}>
                  <div className="mb-1 border-b border-line px-2.5 pb-2.5 pt-1.5">
                    <p className="truncate font-semibold">{me.name}</p>
                    <p className="text-[0.875rem] text-soft">{me.role}</p>
                  </div>
                  {account}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-[84rem] px-4 pb-28 pt-5 md:px-6 md:pb-16 md:pt-7 lg:px-8">
        <div key={path} className="o-page">
          {children}
        </div>
      </main>

      <nav
        className="no-print fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Quick menu"
      >
        {nav
          .filter((n) => n.main)
          .slice(0, 5)
          .map((n) => {
            const Icon = ICONS[n.icon],
              on = isOn(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`relative flex h-15 flex-col items-center justify-center gap-0.5 text-[0.6875rem] ${on ? "font-semibold text-brand-ink" : "text-soft"}`}
              >
                <Icon size={21} strokeWidth={on ? 2.2 : 1.7} aria-hidden />
                {n.short ?? n.label}
                {n.count ? (
                  <span className="num absolute left-1/2 top-1.5 ml-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[0.625rem] font-semibold text-on-brand">
                    {n.count > 99 ? "99+" : n.count}
                  </span>
                ) : null}
              </Link>
            );
          })}
      </nav>
    </div>
  );
}
