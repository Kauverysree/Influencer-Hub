import { asc, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { getMasters } from "@/lib/masters";
import type { Field } from "@/lib/fields";
import { ShortlistMaker } from "./admin-client";
export async function ShortlistPage({ row }: { row?: typeof t.shortlists.$inferSelect }) {
  const m = await getMasters();
  const people = (await db.select().from(t.influencers).where(isNull(t.influencers.deletedAt)).orderBy(asc(t.influencers.name))).filter(
    (p) => p.status === "active",
  );
  const brands = await db.select().from(t.brands).where(isNull(t.brands.deletedAt)).orderBy(asc(t.brands.name));
  const fields: Field[] = [
    { name: "title", label: "Title", type: "text", required: true, max: 100, wide: true, placeholder: "Evening wear picks" },
    { name: "brandId", label: "For which brand", type: "select", options: brands.map((b) => ({ value: b.id, label: b.name })), wide: true },
    { name: "message", label: "Message on the page", type: "textarea", max: 600 },
    { name: "expiresOn", label: "Stops working after", type: "date", wide: true },
    { name: "active", label: "Link is on", type: "toggle" },
  ];
  return (
    <div className="panel p-4 md:p-6">
      <ShortlistMaker
        id={row?.id ?? null}
        fields={fields}
        initial={row ?? { active: true }}
        picked={row?.influencerIds ?? []}
        people={people.map((p) => ({
          id: p.id,
          name: p.name,
          photo: p.photo,
          about: [m.names(p.nicheIds).join(", "), m.name(p.cityId)].filter(Boolean).join(" in "),
          hidden: !p.visible,
        }))}
      />
    </div>
  );
}
