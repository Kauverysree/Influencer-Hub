import type { ReactNode } from "react";
import { Shell, type NavItem } from "@/components/shell";
import { can, requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { notesFor, officeCounts } from "@/lib/shell-data";

export default async function Layout({ children }: { children: ReactNode }) {
  const me = await requirePortal("admin"),
    s = await getSettings(),
    mod = s.modules,
    requests = mod.requests && can(me, "requests.manage");
  const { open, unread, people, brands, resets } = await officeCounts();
  const all: (NavItem & { ok: boolean })[] = [
    { href: "/admin", label: "Dashboard", icon: "home", main: true, ok: true },
    { href: "/admin/requests", label: "Requests", icon: "inbox", main: true, count: open, ok: requests },
    { href: "/admin/messages", label: "Messages", icon: "chat", count: unread, ok: requests },
    { href: "/admin/deals", label: "Campaigns", icon: "campaign", main: true, ok: mod.deals && can(me, "deals.view") },
    {
      href: "/admin/influencers",
      label: "Influencers",
      icon: "people",
      main: true,
      count: people,
      group: "People",
      ok: can(me, "influencers.view"),
    },
    { href: "/admin/brands", label: "Brands", icon: "brand", count: brands, group: "People", ok: can(me, "brands.view") },
    { href: "/admin/shortlists", label: "Shortlists", icon: "list", group: "People", ok: mod.shortlists && can(me, "shortlists.manage") },
    {
      href: "/admin/payments",
      label: "Payment tracking",
      short: "Payments",
      icon: "money",
      group: "Money",
      main: true,
      ok: mod.deals && can(me, "money.view"),
    },
    { href: "/admin/reports", label: "Reports", icon: "chart", group: "Money", ok: mod.reports && can(me, "reports.view") },
    { href: "/admin/website", label: "Website", icon: "globe", group: "Setup", ok: can(me, "website.manage") },
    { href: "/admin/master", label: "Master data", icon: "master", group: "Setup", ok: can(me, "master.manage") },
    { href: "/admin/fields", label: "Extra fields", icon: "fields", group: "Setup", ok: can(me, "master.manage") },
    {
      href: "/admin/templates",
      label: "WhatsApp texts",
      icon: "message",
      group: "Setup",
      ok: mod.templates && can(me, "templates.manage"),
    },
    { href: "/admin/users", label: "Logins and roles", icon: "users", count: resets, group: "Setup", ok: can(me, "users.manage") },
    { href: "/admin/settings", label: "Settings", icon: "settings", group: "Setup", ok: can(me, "settings.manage") },
    { href: "/admin/activity", label: "Activity", icon: "activity", group: "Setup", ok: can(me, "activity.view") },
    {
      href: "/admin/bin",
      label: "Bin",
      icon: "bin",
      group: "Setup",
      ok: ["influencers.delete", "brands.delete", "deals.delete"].some((p) => can(me, p)),
    },
  ];
  return (
    <Shell
      search
      nav={all.filter((n) => n.ok).map(({ ok: _, ...n }) => n)}
      business={s.brand.name}
      logo={s.brand.logo}
      me={{ name: me.name, role: me.role, office: true }}
      notes={await notesFor(me.id)}
      site={mod.website}
    >
      {children}
    </Shell>
  );
}
