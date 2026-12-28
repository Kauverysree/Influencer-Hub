import { saveDeal } from "@/actions/deals";
import { SmartForm } from "@/components/form";
import { PageHead } from "@/components/bits";
import { dealFields } from "@/lib/forms";
import { getMasters } from "@/lib/masters";
import { requirePerm } from "@/lib/session";
import { today } from "@/lib/format";
export const metadata = { title: "New campaign" };
export default async function Page({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  await requirePerm("deals.edit");
  const q = await searchParams,
    m = await getMasters();
  return (
    <>
      <PageHead
        title="New campaign"
        back={{ href: "/admin/deals", label: "Campaigns" }}
        note="Add the influencers and amounts on the next screen."
      />
      <div className="panel max-w-3xl p-5 md:p-6">
        <SmartForm
          sticky
          fields={await dealFields()}
          submit="Create campaign"
          action={saveDeal.bind(null, null)}
          initial={{ brandId: Number(q.brand) || null, stageId: m.list("deal_stage")[0]?.id, startsOn: today() }}
        />
      </div>
    </>
  );
}
