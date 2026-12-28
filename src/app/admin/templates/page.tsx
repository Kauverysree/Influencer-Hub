import { asc } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removeTemplate, saveTemplate } from "@/actions/content";
import type { Field } from "@/lib/fields";
import { requirePerm } from "@/lib/session";
import { TEMPLATE_WORDS } from "@/lib/config";
import { Empty, PageHead } from "@/components/bits";
import { ActButton, DialogButton } from "@/components/ui";
import { SmartForm } from "@/components/form";
export const metadata = { title: "WhatsApp texts" };
export default async function Page() {
  await requirePerm("templates.manage");
  const rows = await db.select().from(t.templates).orderBy(asc(t.templates.audience), asc(t.templates.sort), asc(t.templates.id));
  const f: Field[] = [
    { name: "name", label: "Name", type: "text", required: true, max: 60 },
    {
      name: "audience",
      label: "Sent to",
      type: "select",
      required: true,
      options: [
        { value: "brand", label: "Brands" },
        { value: "influencer", label: "Influencers" },
      ],
    },
    {
      name: "body",
      label: "Message",
      type: "textarea",
      required: true,
      max: 1500,
      hint: `These words are filled in for you: ${TEMPLATE_WORDS.map((w) => `{${w}}`).join(" ")}`,
    },
    { name: "active", label: "In use", type: "toggle" },
  ];
  return (
    <>
      <PageHead
        title="WhatsApp texts"
        note="Ready-made messages. Press WhatsApp on a brand, an influencer or a campaign, pick one, and WhatsApp opens with it typed. You press send."
      >
        <DialogButton className="btn btn-main" label="Add message" title="Add a message">
          <SmartForm fields={f} initial={{ active: true, audience: "brand" }} submit="Add message" action={saveTemplate.bind(null, null)} />
        </DialogButton>
      </PageHead>
      <div className="panel rows">
        {rows.map((r) => (
          <div key={r.id} className="grid gap-3 px-4 py-3.5 md:px-5 md:grid-cols-[1fr_auto]">
            <div>
              <p className="font-medium">
                {r.name}
                <span className="font-normal text-soft">
                  {" "}
                  for {r.audience}s{!r.active && ", not in use"}
                </span>
              </p>
              <p className="mt-1 max-w-prose whitespace-pre-line text-soft">{r.body}</p>
            </div>
            <div className="flex items-start">
              <DialogButton className="btn btn-text btn-small" label="Change" title={`Change ${r.name}`}>
                <SmartForm fields={f} initial={r} action={saveTemplate.bind(null, r.id)} />
              </DialogButton>
              <ActButton
                className="btn btn-text btn-small text-bad"
                title={`Delete ${r.name}?`}
                confirm="The message is removed for good."
                action={removeTemplate.bind(null, r.id)}
              >
                Delete
              </ActButton>
            </div>
          </div>
        ))}
        {!rows.length && <Empty title="No messages yet" />}
      </div>
    </>
  );
}
