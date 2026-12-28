import { soft } from "@/lib/colors";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { ArrowDown, ArrowUp } from "lucide-react";
import { db, schema as t } from "@/db";
import { moveMasterItem, removeMasterItem, removeMasterType, saveMasterItem, saveMasterType, setMasterItem } from "@/actions/master";
import { FIXED_LISTS, MASTER_META, REQUEST_KINDS, WITH_COLOR } from "@/lib/config";
import { getMasters } from "@/lib/masters";
import { masterFields } from "@/lib/forms";
import { requirePerm } from "@/lib/session";
import { Empty, PageHead } from "@/components/bits";
import { ActButton, DialogButton, Switch } from "@/components/ui";
import { SmartForm } from "@/components/form";
export const metadata = { title: "Master data" };
export default async function Page({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  await requirePerm("master.manage");
  const q = await searchParams;
  const m = await getMasters(),
    types = await db.select().from(t.masterTypes).orderBy(asc(t.masterTypes.sort), asc(t.masterTypes.name)),
    now = types.find((x) => x.key === q.list) ?? types[0];
  const items = m.items.filter((i) => i.type === now.key),
    color = WITH_COLOR.includes(now.key),
    fields = masterFields(now.key, color),
    meta = MASTER_META[now.key] ?? [],
    fixed = FIXED_LISTS.includes(now.key);
  const about = (i: (typeof items)[number]) =>
    meta
      .filter((f) => f.type !== "color")
      .map((f) =>
        f.type === "select"
          ? f.options?.find((o) => o.value === i.meta[f.name])?.label
          : f.name === "percent"
            ? `${i.meta[f.name]}%`
            : i.meta[f.name],
      )
      .filter(Boolean)
      .join(", ");
  return (
    <>
      <PageHead
        title="Master data"
        note="These lists fill every dropdown in the app. Hide an entry to stop using it without losing old records."
      >
        <DialogButton label="New list" title="Add a new list">
          <SmartForm
            submit="Add list"
            action={saveMasterType}
            fields={[
              {
                name: "name",
                label: "Name of the list",
                type: "text",
                required: true,
                max: 50,
                wide: true,
                placeholder: "Shoot locations",
              },
              {
                name: "hint",
                label: "What is it for?",
                type: "text",
                max: 120,
                wide: true,
                hint: "To use it on a form, create an extra field and choose this list.",
              },
            ]}
          />
        </DialogButton>
      </PageHead>
      <div className="grid items-start gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Lists" className="panel flex gap-1 overflow-x-auto p-1.5 md:block md:space-y-0.5 md:overflow-visible">
          {types.map((x) => (
            <Link
              key={x.key}
              href={`/admin/master?list=${x.key}`}
              aria-current={x.key === now.key ? "page" : undefined}
              className={`flex min-h-9 items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 ${x.key === now.key ? "bg-tint font-semibold text-brand-ink" : "hover:bg-page"}`}
            >
              {x.name}
              <span className="num text-[0.875rem] font-normal text-soft">{m.items.filter((i) => i.type === x.key).length}</span>
            </Link>
          ))}
        </nav>
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="title text-[1.0625rem]">{now.name}</h2>
              <p className="text-soft">{now.hint}</p>
            </div>
            <div className="flex gap-2">
              {!now.system && (
                <ActButton
                  className="btn btn-text text-bad"
                  title={`Delete the list ${now.name}?`}
                  confirm="All entries in this list are deleted too."
                  action={removeMasterType.bind(null, now.key)}
                >
                  Delete list
                </ActButton>
              )}
              {!fixed && (
                <DialogButton className="btn btn-main" label="Add entry" title={`Add to ${now.name.toLowerCase()}`}>
                  <SmartForm fields={fields} submit="Add entry" action={saveMasterItem.bind(null, now.key, null)} />
                </DialogButton>
              )}
            </div>
          </div>
          <div className="panel rows">
            {items.map((i, n) => (
              <div key={i.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 ${i.active ? "" : "bg-page"}`}>
                {!fixed && (
                  <div className="flex">
                    <ActButton
                      ariaLabel={`Move ${i.name} up`}
                      className={`grid h-9 w-8 place-items-center rounded-md hover:bg-page ${n === 0 ? "invisible" : ""}`}
                      action={moveMasterItem.bind(null, i.id, -1)}
                    >
                      <ArrowUp size={17} />
                    </ActButton>
                    <ActButton
                      ariaLabel={`Move ${i.name} down`}
                      className={`grid h-9 w-8 place-items-center rounded-md hover:bg-page ${n === items.length - 1 ? "invisible" : ""}`}
                      action={moveMasterItem.bind(null, i.id, 1)}
                    >
                      <ArrowDown size={17} />
                    </ActButton>
                  </div>
                )}
                {color && (
                  <span aria-hidden className="h-5 w-5 shrink-0 rounded-[5px]" style={{ background: soft(i.color ?? "#D0CBDD") }} />
                )}
                <div className="min-w-32 flex-1">
                  <p className={`font-semibold ${i.active ? "" : "text-soft"}`}>
                    {i.name}
                    {!i.active && " (hidden)"}
                  </p>
                  {(about(i) || fixed) && (
                    <p className="text-[0.875rem] text-soft">
                      {fixed ? REQUEST_KINDS.find((k) => k.value === i.meta.kind)?.label : about(i)}
                    </p>
                  )}
                </div>
                {!fixed && (
                  <Switch
                    on={i.active}
                    label={`Use ${i.name}`}
                    action={async (v) => {
                      "use server";
                      return setMasterItem(i.id, v);
                    }}
                  />
                )}
                <div className="flex">
                  <DialogButton className="btn btn-text btn-small" label="Change" title={`Change ${i.name}`}>
                    <SmartForm
                      fields={fields}
                      initial={{ name: i.name, color: i.color, ...i.meta }}
                      action={saveMasterItem.bind(null, now.key, i.id)}
                    />
                  </DialogButton>
                  {!fixed && (
                    <ActButton
                      className="btn btn-text btn-small text-bad"
                      title={`Delete ${i.name}?`}
                      confirm="Entries that are in use cannot be deleted, only hidden."
                      action={removeMasterItem.bind(null, i.id)}
                    >
                      Delete
                    </ActButton>
                  )}
                </div>
              </div>
            ))}
            {!items.length && <Empty title="This list is empty">Add the first entry to start using it.</Empty>}
          </div>
        </section>
      </div>
    </>
  );
}
