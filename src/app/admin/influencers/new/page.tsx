import { saveInfluencer } from "@/actions/people";
import { SmartForm } from "@/components/form";
import { PageHead } from "@/components/bits";
import { influencerFields } from "@/lib/forms";
import { requirePerm } from "@/lib/session";
export const metadata = { title: "Add influencer" };
export default async function Page() {
  await requirePerm("influencers.edit");
  return (
    <>
      <PageHead
        title="Add influencer"
        back={{ href: "/admin/influencers", label: "Influencers" }}
        note="After saving, you can add their social media, prices and past work."
      />
      <div className="panel max-w-3xl p-5 md:p-6">
        <SmartForm
          sticky
          fields={await influencerFields()}
          initial={{ status: "active", visible: true }}
          submit="Add influencer"
          action={saveInfluencer.bind(null, null)}
        />
      </div>
    </>
  );
}
