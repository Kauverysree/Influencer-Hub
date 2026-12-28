import { ImportForm } from "@/components/admin-client";
import { PageHead } from "@/components/bits";
import { requirePerm } from "@/lib/session";
export const metadata = { title: "Add from Excel" };
export default async function Page() {
  await requirePerm("influencers.edit");
  return (
    <>
      <PageHead
        title="Add from Excel"
        back={{ href: "/admin/influencers", label: "Influencers" }}
        note={
          <>
            Use these column titles in the first row: name, phone, email, city, niche, language, instagram, instagram followers, youtube,
            youtube followers. Only name is needed.
          </>
        }
      />
      <div className="panel max-w-4xl p-5 md:p-6">
        <ImportForm />
      </div>
    </>
  );
}
