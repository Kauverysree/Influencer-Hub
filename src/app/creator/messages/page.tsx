import { redirect } from "next/navigation";
import { seenMessages, writeToOffice } from "@/actions/messages";
import { PageHead } from "@/components/bits";
import { Chat } from "@/components/chat";
import { threadOf } from "@/lib/messages";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Messages" };
export default async function Page() {
  const me = await requirePortal("influencer"),
    side = { influencerId: me.influencerId! };
  if (!(await getSettings()).modules.requests) redirect("/creator");
  return (
    <>
      <PageHead title="Messages" note="Write to the office about a request, a post or a payment. They talk to the brand for you." />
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
