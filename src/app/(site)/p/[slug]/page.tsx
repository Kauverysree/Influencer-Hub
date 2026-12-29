import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema as t } from "@/db";
import { Prose } from "@/components/bits";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const [p] = await db
    .select()
    .from(t.sitePages)
    .where(and(eq(t.sitePages.slug, (await params).slug), eq(t.sitePages.visible, true)));
  if (!p) notFound();
  return (
    <article className="mx-auto max-w-[46rem] px-4 pt-8 md:px-8 md:pt-12">
      <h1 className="display mb-6 text-[calc(var(--heading-size)*clamp(1.875rem,4vw,2.75rem))]">{p.title}</h1>
      <div className="text-[1rem]">
        <Prose text={p.body} />
      </div>
    </article>
  );
}
