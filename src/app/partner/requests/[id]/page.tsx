import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { replyToOffice, withdrawRequest } from "@/actions/requests";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { requestsForBrand } from "@/lib/portal-data";
import { canStep } from "@/lib/flow";
import { day, rupees, dayOf } from "@/lib/format";
import { Facts, PageHead, Panel, Steps } from "@/components/bits";
import { Avatar } from "@/components/avatar";
import { RequestStep } from "@/components/brand-parts";
import { SmartForm } from "@/components/form";
import { ActButton } from "@/components/ui";
export const metadata = { title: "Request" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    id = Number((await params).id);
  if (!s.modules.requests) redirect("/partner");
  const r = (await requestsForBrand(me.brandId!)).find((x) => x.id === id);
  if (!r) notFound();
  const at = (k: string[]) => k.includes(r.state),
    who = r.person?.split(" ")[0] ?? "The influencer";
  return (
    <>
      <PageHead
        back={{ href: "/partner/requests", label: "Requests" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {r.title || "Request"}
            <RequestStep state={r.state} />
          </span>
        }
        note={
          <>
            <span className="num">{r.no}</span>, sent on {day(dayOf(r.createdAt))}
          </>
        }
      >
        {r.dealId && s.modules.deals && (
          <Link href={`/partner/deals/${r.dealId}`} className="btn btn-main">
            Open the campaign
          </Link>
        )}
        <Link href="/partner/messages" className="btn btn-line">
          Write to us
        </Link>
        {canStep("withdraw", r.state) && (
          <ActButton
            className="btn btn-text text-bad"
            title="Take this request back?"
            confirm="We stop working on it. You can always send a new one."
            confirmLabel="Take it back"
            action={withdrawRequest.bind(null, r.id)}
          >
            Take back
          </ActButton>
        )}
      </PageHead>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="space-y-4">
          {r.state === "info" && (
            <Panel title="We have a question">
              <p className="mb-4 whitespace-pre-line">{r.question}</p>
              <SmartForm
                submit="Send answer"
                fields={[{ name: "reply", label: "Your answer", type: "textarea", required: true, max: 2000 }]}
                action={replyToOffice.bind(null, r.id)}
              />
            </Panel>
          )}
          {r.state === "rejected" && r.reason && (
            <p className="note">
              <span className="font-semibold">Why we said no: </span>
              {r.reason}
            </p>
          )}
          {r.state === "declined" && (
            <p className="note">{who} cannot do this one. We are looking for someone else and will write to you.</p>
          )}
          <Panel title="What you asked for">
            {r.person && (
              <div className="mb-4 flex items-center gap-3">
                <Avatar name={r.person} photo={r.photo} size={40} />
                <p className="font-medium">{r.person}</p>
              </div>
            )}
            <p className="max-w-[68ch] whitespace-pre-line">{r.message}</p>
            <div className="mt-4 border-t border-line pt-4">
              <Facts
                wide
                items={[
                  ["Work", [r.quantity > 1 && `${r.quantity} ×`, r.work].filter(Boolean).join(" ")],
                  ["Your budget", r.budget ? rupees(r.budget) : ""],
                  ["Needed by", day(r.neededBy)],
                  ["Our price", s.brandLogin.seeMoney && r.price ? rupees(r.price) : ""],
                ]}
              />
            </div>
            {r.question && r.reply && (
              <div className="mt-4 space-y-1 border-t border-line pt-4">
                <p>
                  <span className="text-soft">We asked: </span>
                  {r.question}
                </p>
                <p>
                  <span className="text-soft">You answered: </span>
                  {r.reply}
                </p>
              </div>
            )}
          </Panel>
        </div>
        <Panel title="Progress">
          <Steps
            items={[
              { title: "You sent the request", at: day(dayOf(r.createdAt)), state: "done" },
              at(["rejected", "withdrawn"])
                ? { title: r.state === "rejected" ? "We could not approve it" : "You took it back", state: "stopped" }
                : {
                    title: at(["new", "info"]) ? "We look at it" : "We approved it",
                    note: r.state === "info" ? "Waiting for your answer" : undefined,
                    state: at(["new", "info"]) ? "now" : "done",
                  },
              ...(at(["rejected", "withdrawn"])
                ? []
                : [
                    {
                      title:
                        r.state === "declined" ? `${who} said no` : at(["accepted", "campaign"]) ? `${who} said yes` : `${who} answers`,
                      state:
                        r.state === "declined"
                          ? "stopped"
                          : at(["accepted", "campaign"])
                            ? "done"
                            : r.state === "approved"
                              ? "now"
                              : "later",
                    } as const,
                    {
                      title: "Campaign starts",
                      state: r.state === "campaign" ? "done" : r.state === "accepted" ? "now" : "later",
                    } as const,
                  ]),
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
