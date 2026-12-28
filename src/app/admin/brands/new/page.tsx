import { saveBrand } from "@/actions/people";
import { SmartForm } from "@/components/form";
import { PageHead } from "@/components/bits";
import { brandFields } from "@/lib/forms";
import { requirePerm } from "@/lib/session";
export const metadata = { title: "Add brand" };
export default async function Page() {
  await requirePerm("brands.edit");
  return (
    <>
      <PageHead title="Add brand" back={{ href: "/admin/brands", label: "Brands" }} />
      <div className="panel max-w-3xl p-5 md:p-6">
        <SmartForm
          sticky
          fields={await brandFields()}
          initial={{ status: "active" }}
          submit="Add brand"
          action={saveBrand.bind(null, null)}
        />
      </div>
    </>
  );
}
