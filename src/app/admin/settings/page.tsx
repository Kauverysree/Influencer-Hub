import { eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { clearSampleData } from "@/actions/setup";
import { can, requirePerm } from "@/lib/session";
import { PageHead, Tabs } from "@/components/bits";
import { ActButton } from "@/components/ui";
import { SettingsForm } from "@/components/settings-page";
export const metadata = { title: "Settings" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requirePerm("settings.manage"),
    q = (await searchParams).tab ?? "money";
  const tabs = [
    { key: "money", label: "Campaigns" },
    { key: "influencerLogin", label: "Influencer login" },
    { key: "brandLogin", label: "Brand login" },
    ...(can(me, "super")
      ? [
          { key: "modules", label: "Modules" },
          { key: "sample", label: "Sample data" },
        ]
      : []),
  ];
  const tab = tabs.some((x) => x.key === q) ? q : "money";
  const samples =
    tab === "sample"
      ? (await db.$count(t.influencers, eq(t.influencers.isSample, true))) + (await db.$count(t.user, eq(t.user.isSample, true)))
      : 0;
  return (
    <>
      <PageHead title="Settings" />
      <Tabs now={tab} items={tabs.map((x) => ({ ...x, href: `/admin/settings?tab=${x.key}` }))} />
      {tab !== "sample" ? (
        <SettingsForm group={tab} />
      ) : (
        <div className="panel max-w-3xl p-5 md:p-6">
          <h2 className="title text-[1.0625rem]">Sample data</h2>
          {samples ? (
            <>
              <p className="my-4 max-w-prose">
                The app has made-up influencers, brands, campaigns and four test logins. The test logins stop working by themselves once the
                app is online, but remove all of this before you add real people.
              </p>
              <ActButton
                className="btn btn-bad"
                title="Remove all sample data?"
                confirm="All sample influencers, brands, requests, campaigns, payments and logins are deleted for good. Everything you added yourself stays."
                confirmLabel="Remove sample data"
                action={clearSampleData}
              >
                Remove sample data
              </ActButton>
            </>
          ) : (
            <p className="mt-4">There is no sample data in the app.</p>
          )}
        </div>
      )}
    </>
  );
}
