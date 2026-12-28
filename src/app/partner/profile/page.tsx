import { eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { saveMyBrand } from "@/actions/outside";
import { requirePortal } from "@/lib/session";
import { brandFields } from "@/lib/forms";
import { spreadCustom } from "@/lib/masters";
import { PageHead } from "@/components/bits";
import { SmartForm } from "@/components/form";
export const metadata = { title: "Our details" };
export default async function Page() {
  const me = await requirePortal("brand"),
    [r] = await db.select().from(t.brands).where(eq(t.brands.id, me.brandId!)),
    fields = await brandFields(r, true);
  const initial = Object.fromEntries(Object.entries({ ...r, ...spreadCustom(r.custom) }).filter(([k]) => fields.some((f) => f.name === k)));
  return (
    <>
      <PageHead title="Our details" note="Keep these up to date so we can reach you." />
      <div className="panel max-w-3xl p-5 md:p-6">
        <SmartForm sticky fields={fields} initial={initial} submit="Save details" action={saveMyBrand} />
      </div>
    </>
  );
}
