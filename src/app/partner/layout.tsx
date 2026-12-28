import type { ReactNode } from "react";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { Shell, type NavItem } from "@/components/shell";
import { PickProvider } from "@/components/site";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { notesFor } from "@/lib/shell-data";
import { dealsForBrand } from "@/lib/portal-data";
export default async function Layout({ children }: { children: ReactNode }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    id = me.brandId!,
    on = s.modules.deals,
    ask = s.modules.requests;
  const [deals, questions, unread, [b], notes] = await Promise.all([
    on && s.brandLogin.canApprove ? dealsForBrand(id) : [],
    ask ? db.$count(t.requests, and(eq(t.requests.brandId, id), eq(t.requests.state, "info"))) : 0,
    db.$count(t.messages, and(eq(t.messages.brandId, id), eq(t.messages.fromOffice, true), isNull(t.messages.readAt))),
    db.select({ name: t.brands.name, logo: t.brands.logo }).from(t.brands).where(eq(t.brands.id, id)),
    notesFor(me.id),
  ]);
  const nav: NavItem[] = [
    { href: "/partner", label: "Dashboard", icon: "home", main: true },
    { href: "/partner/influencers", label: "Find influencers", short: "Find", icon: "search", main: true },
    ...(ask ? ([{ href: "/partner/requests", label: "Requests", icon: "inbox", main: true, count: questions }] as NavItem[]) : []),
    ...(on
      ? ([
          {
            href: "/partner/deals",
            label: "Campaigns",
            icon: "campaign",
            main: true,
            count: deals
              .filter((d) => !d.cancelled)
              .flatMap((d) => d.items)
              .filter((i) => i.post === "shared").length,
          },
        ] as NavItem[])
      : []),
    ...(on && s.brandLogin.seeMoney
      ? ([{ href: "/partner/transactions", label: "Transactions", short: "Payments", icon: "bill", main: true }] as NavItem[])
      : []),
    ...(ask ? ([{ href: "/partner/messages", label: "Messages", icon: "chat", group: "Our account", count: unread }] as NavItem[]) : []),
    { href: "/partner/profile", label: "Our details", icon: "brand", group: "Our account" },
  ];
  return (
    <PickProvider>
      <Shell
        nav={nav}
        business={s.brand.name}
        logo={s.brand.logo}
        me={{ name: b?.name ?? me.name, role: "Brand", photo: b?.logo, square: true, office: false }}
        notes={notes}
        site={s.modules.website}
        help={{ phone: s.contact.phone, messages: ask ? "/partner/messages" : undefined }}
      >
        {children}
      </Shell>
    </PickProvider>
  );
}
