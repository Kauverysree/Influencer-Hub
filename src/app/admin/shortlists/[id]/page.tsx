import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import { PageHead } from "@/components/bits";
import { ShortlistPage } from "@/components/shortlist-page";
import { requirePerm } from "@/lib/session";
export const metadata = { title: "Shortlist" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("shortlists.manage");
  const id = Number((await params).id),
    [row] = Number.isInteger(id) ? await db.select().from(t.shortlists).where(eq(t.shortlists.id, id)) : [];
  if (!row) notFound();
  return (
    <>
      <PageHead title={row.title} back={{ href: "/admin/shortlists", label: "Shortlists" }} />
      <ShortlistPage row={row} />
    </>
  );
}
