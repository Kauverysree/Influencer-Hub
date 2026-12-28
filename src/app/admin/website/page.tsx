import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removePage, savePage } from "@/actions/content";
import type { Field } from "@/lib/fields";
import { requirePerm } from "@/lib/session";
import { Badge, Empty, PageHead, Tabs, tone } from "@/components/bits";
import { ActButton, DialogButton } from "@/components/ui";
import { SmartForm } from "@/components/form";
import { SettingsForm } from "@/components/settings-page";
export const metadata = { title: "Website" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePerm("website.manage");
  const tab = (await searchParams).tab ?? "website",
    group = ["website", "brand", "contact"].includes(tab) ? tab : null;
  const pages = await db.select().from(t.sitePages).orderBy(asc(t.sitePages.sort), asc(t.sitePages.id));
  const f: Field[] = [
    { name: "title", label: "Page title", type: "text", required: true, max: 60, wide: true },
    {
      name: "body",
      label: "Text",
      type: "textarea",
      hint: "Leave an empty line between paragraphs. Start a line with # for a heading, or with - for a list.",
    },
    {
      name: "place",
      label: "Put the link in",
      type: "select",
      required: true,
      options: [
        { value: "menu", label: "Top menu" },
        { value: "footer", label: "Bottom of the page" },
      ],
    },
    { name: "sort", label: "Position", type: "number" },
    { name: "visible", label: "Show this page", type: "toggle" },
  ];
  return (
    <>
      <PageHead title="Website">
        <Link href="/" target="_blank" className="btn btn-line">
          Open the website
        </Link>
      </PageHead>
      <Tabs
        now={tab}
        items={[
          { key: "website", label: "Home page", href: "/admin/website" },
          { key: "brand", label: "Name, logo and colours", href: "/admin/website?tab=brand" },
          { key: "contact", label: "Contact details", href: "/admin/website?tab=contact" },
          { key: "pages", label: "Pages", href: "/admin/website?tab=pages" },
        ]}
      />
      {group && <SettingsForm group={group} />}
      {tab === "pages" && (
        <>
          <div className="mb-4 flex justify-end">
            <DialogButton wide className="btn btn-main" label="Add page" title="Add a page">
              <SmartForm fields={f} initial={{ visible: true, place: "menu" }} submit="Add page" action={savePage.bind(null, null)} />
            </DialogButton>
          </div>
          <div className="panel rows">
            {pages.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                <div>
                  <p className="font-medium">{p.title}</p>
                  <Badge color={p.visible ? tone.good : tone.calm}>
                    {p.visible ? `Showing in the ${p.place === "menu" ? "top menu" : "bottom links"}` : "Hidden"}
                  </Badge>
                </div>
                <div className="flex">
                  {p.visible && (
                    <Link href={`/p/${p.slug}`} target="_blank" className="btn btn-text btn-small">
                      Open
                    </Link>
                  )}
                  <DialogButton wide className="btn btn-text btn-small" label="Change" title={`Change ${p.title}`}>
                    <SmartForm fields={f} initial={p} action={savePage.bind(null, p.id)} />
                  </DialogButton>
                  <ActButton
                    className="btn btn-text btn-small text-bad"
                    title={`Delete ${p.title}?`}
                    confirm="The page is removed for good."
                    action={removePage.bind(null, p.id)}
                  >
                    Delete
                  </ActButton>
                </div>
              </div>
            ))}
            {!pages.length && <Empty title="No pages yet">Add an About page, terms or anything else you need.</Empty>}
          </div>
        </>
      )}
    </>
  );
}
