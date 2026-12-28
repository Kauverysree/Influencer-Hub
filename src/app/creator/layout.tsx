import type { ReactNode } from "react";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { Shell, type NavItem } from "@/components/shell";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { notesFor } from "@/lib/shell-data";
import { dealsForInfluencer, requestsForInfluencer } from "@/lib/portal-data";
import { openOffers } from "@/components/creator-parts";
export default async function Layout({ children }: { children: ReactNode }) {
  const me = await requirePortal("influencer"),
    s = await getSettings(),
    id = me.influencerId!,
    on = s.modules.deals;
  const [deals, requests, unread, [p], notes] = await Promise.all([
    on ? dealsForInfluencer(id) : [],
    s.modules.requests ? requestsForInfluencer(id) : [],
    db.$count(t.messages, and(eq(t.messages.influencerId, id), eq(t.messages.fromOffice, true), isNull(t.messages.readAt))),
    db.select({ name: t.influencers.name, photo: t.influencers.photo }).from(t.influencers).where(eq(t.influencers.id, id)),
    notesFor(me.id),
  ]);
  const nav: NavItem[] = [
    { href: "/creator", label: "Dashboard", icon: "home", main: true },
    { href: "/creator/requests", label: "Requests", icon: "inbox", main: true, count: openOffers(requests, deals).length },
    ...(on
      ? ([
          {
            href: "/creator/deals",
            label: "Campaigns",
            icon: "campaign",
            main: true,
            count: deals
              .filter((d) => !d.cancelled)
              .flatMap((d) => d.items)
              .filter((i) => i.answer === "accepted" && i.postStatus === "changes").length,
          },
        ] as NavItem[])
      : []),
    ...(on && s.influencerLogin.seeMoney
      ? ([{ href: "/creator/earnings", label: "Earnings", icon: "wallet", main: true }] as NavItem[])
      : []),
    { href: "/creator/profile", label: "My profile", short: "Profile", icon: "users", main: true, group: "About me" },
    { href: "/creator/work", label: "Portfolio", icon: "work", group: "About me" },
    ...(s.modules.requests
      ? ([{ href: "/creator/messages", label: "Messages", icon: "chat", group: "Help", count: unread }] as NavItem[])
      : []),
  ];
  return (
    <Shell
      nav={nav}
      business={s.brand.name}
      logo={s.brand.logo}
      me={{ name: p?.name ?? me.name, role: "Influencer", photo: p?.photo, office: false }}
      notes={notes}
      site={s.modules.website}
      help={{ phone: s.contact.phone, messages: s.modules.requests ? "/creator/messages" : undefined }}
    >
      {children}
    </Shell>
  );
}
