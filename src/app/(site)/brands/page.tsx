import { publicBrands } from "@/lib/site-data";
import { needWebsite } from "@/lib/site-nav";
import { notFound } from "next/navigation";
import { BrandWall, Cta } from "@/components/web/parts";
import { SampleNote, Shot } from "@/components/web/shot";
export const metadata = { title: "Our brands", description: "Brands we work with, and how to become one of them." };
export default async function Page() {
  const s = await needWebsite();
  if (!s.website.showBrands) notFound();
  const brands = await publicBrands();
  return (
    <>
      <header className="w-wrap w-title">
        <h1 className="w-h1 w-brand">
          Our <em>brands</em>
        </h1>
        <div>
          <p className="w-lead">Businesses that work with creators through us.</p>
        </div>
      </header>
      <section className="w-wrap">
        <BrandWall brands={brands} least={12} />
        <SampleNote show={brands.some((b) => b.isSample)}>
          The names marked “sample” are made up. Your real partners take their place.
        </SampleNote>
      </section>
      <section className="w-wrap w-part w-two">
        <div data-r="up">
          <h2 className="w-h2 w-brand">
            Your logo <em>could be next</em>
          </h2>
          <p className="w-lead">Tell us what you want to promote and we will suggest the creators.</p>
          <Cta href="/for-brands" side="brand">
            Partner with us
          </Cta>
        </div>
        <Shot kind="product" n={0} ratio="1 / 1" />
      </section>
    </>
  );
}
