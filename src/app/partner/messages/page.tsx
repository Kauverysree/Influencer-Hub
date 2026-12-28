import { redirect } from "next/navigation";
import { seenMessages, writeToOffice } from "@/actions/messages";
import { PageHead } from "@/components/bits";
import { Chat } from "@/components/chat";
import { threadOf } from "@/lib/messages";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Messages" };
export default async function Page() {
  const me = await requirePortal("brand"),
    side = { brandId: me.brandId! },
    s = await getSettings();
  if (!s.modules.requests) redirect("/partner");
  const ways = [s.contact.phone && `call ${s.contact.phone}`, s.contact.email && `email ${s.contact.email}`].filter(Boolean).join(" or ");
  return (
    <>
      <PageHead
        title="Messages"
        note={`Write to us about a request, a post or a payment. We talk to the influencers for you.${ways ? ` You can also ${ways}.` : ""}`}
      />
      <div className="panel max-w-3xl overflow-hidden">
        <Chat
          tall
          lines={await threadOf(side, "them")}
          send={writeToOffice}
          seen={seenMessages.bind(null, side)}
          start="No messages yet. Ask us anything."
        />
      </div>
    </>
  );
}
