import { whatsappLink } from "@/lib/format";
import { needWebsite } from "@/lib/site-nav";
import { Closing } from "@/components/web/closing";
export const metadata = { title: "Contact", description: "Tell us about your campaign, or join our influencer network." };
export default async function Page({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const s = await needWebsite(),
    who = (await searchParams).for,
    c = s.contact,
    wa = whatsappLink(c.whatsapp);
  return (
    <>
      <Closing as="h1" title={s.website.closing} start={who === "influencer" ? "influencer" : "brand"} />
      {(c.phone || c.email || wa || c.address) && (
        <section className="w-wrap w-part w-reach">
          <h2 className="w-h3">Or reach us directly</h2>
          <ul>
            {c.phone && (
              <li>
                <a className="num" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>
                  {c.phone}
                </a>
              </li>
            )}
            {wa && (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              </li>
            )}
            {c.email && (
              <li>
                <a href={`mailto:${c.email}`}>{c.email}</a>
              </li>
            )}
            {c.address && <li className="whitespace-pre-line">{c.address}</li>}
          </ul>
        </section>
      )}
    </>
  );
}
