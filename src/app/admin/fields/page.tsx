import { asc } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removeCustomField, saveCustomField } from "@/actions/master";
import type { Field } from "@/lib/fields";
import { requirePerm } from "@/lib/session";
import { PageHead } from "@/components/bits";
import { ActButton, DialogButton } from "@/components/ui";
import { SmartForm } from "@/components/form";
export const metadata = { title: "Extra fields" };
const KINDS = {
  text: "Short text",
  textarea: "Long text",
  number: "Number",
  date: "Date",
  select: "Pick from a list",
  toggle: "Yes or no",
  url: "Link",
} as Record<string, string>;
const WHERE = { influencer: "Influencers", brand: "Brands", deal: "Campaigns" } as Record<string, string>;
export default async function Page() {
  await requirePerm("master.manage");
  const rows = await db.select().from(t.customFields).orderBy(asc(t.customFields.sort), asc(t.customFields.id)),
    types = await db.select().from(t.masterTypes).orderBy(asc(t.masterTypes.name));
  const f: Field[] = [
    {
      name: "entity",
      label: "Add it to",
      type: "select",
      required: true,
      options: Object.entries(WHERE).map(([value, label]) => ({ value, label })),
    },
    {
      name: "type",
      label: "Kind of answer",
      type: "select",
      required: true,
      options: Object.entries(KINDS).map(([value, label]) => ({ value, label })),
    },
    { name: "label", label: "Label", type: "text", required: true, max: 60, wide: true, placeholder: "T-shirt size" },
    {
      name: "masterType",
      label: "Take the choices from a master list",
      type: "select",
      wide: true,
      options: types.map((x) => ({ value: x.key, label: x.name })),
      when: { name: "type", is: "select" },
    },
    { name: "options", label: "Or type the choices, one per line", type: "lines", when: { name: "type", is: "select" } },
    { name: "required", label: "Must be filled in", type: "toggle" },
    { name: "isPublic", label: "Show on the influencer's public page", type: "toggle", when: { name: "entity", is: "influencer" } },
    { name: "ownerCanEdit", label: "Influencers and brands can fill it in from their own login", type: "toggle" },
    { name: "active", label: "In use", type: "toggle" },
  ];
  return (
    <>
      <PageHead
        title="Extra fields"
        note="Need to save something the forms do not ask for? Add your own field here. It appears on the form straight away."
      >
        <DialogButton wide className="btn btn-main" label="Add field" title="Add a field">
          <SmartForm
            fields={f}
            initial={{ active: true, entity: "influencer", type: "text" }}
            submit="Add field"
            action={saveCustomField.bind(null, null)}
          />
        </DialogButton>
      </PageHead>
      <div className="space-y-5">
        {Object.entries(WHERE).map(([k, title]) => (
          <section key={k}>
            <h2 className="title mb-2 text-[1.0625rem]">{title}</h2>
            <div className="panel rows">
              {rows
                .filter((r) => r.entity === k)
                .map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                    <div>
                      <p className="font-medium">
                        {r.label}
                        {!r.active && <span className="font-normal text-soft"> (not in use)</span>}
                      </p>
                      <p className="text-[0.875rem] text-soft">
                        {[KINDS[r.type], r.required && "must be filled in", r.isPublic && "public", r.ownerCanEdit && "they can fill it in"]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </div>
                    <div className="flex">
                      <DialogButton wide className="btn btn-text btn-small" label="Change" title={`Change ${r.label}`}>
                        <SmartForm
                          fields={f.map((x) =>
                            x.name === "entity" ? { ...x, options: x.options!.filter((o) => o.value === r.entity) } : x,
                          )}
                          initial={r}
                          action={saveCustomField.bind(null, r.id)}
                        />
                      </DialogButton>
                      <ActButton
                        className="btn btn-text btn-small text-bad"
                        title={`Delete ${r.label}?`}
                        confirm="The field disappears from the forms. If you only want to stop using it, switch off In use instead."
                        action={removeCustomField.bind(null, r.id)}
                      >
                        Delete
                      </ActButton>
                    </div>
                  </div>
                ))}
              {!rows.some((r) => r.entity === k) && <p className="px-4 py-6 text-soft">No extra fields.</p>}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
