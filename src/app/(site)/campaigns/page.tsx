import { notFound } from "next/navigation";
import { publicWork } from "@/lib/public-work";
import { needWebsite } from "@/lib/site-nav";
import { CampaignGrid, Cta } from "@/components/web/parts";
import { SampleNote } from "@/components/web/shot";
export const metadata = { title: "Campaigns", description: "Work our influencers have made with brands." };
export default async function Page() {
  const s = await needWebsite();
  if (!s.website.showWork) notFound();
  const works = await publicWork(undefined, 40);
  return (
    <div className="w-night w-night-page">
      <header className="w-wrap w-title">
        <h1 className="w-h1">Campaigns</h1>
        <div>
          <p className="w-lead">Work our creators have made, for brands and for their own followers.</p>
        </div>
      </header>
      <div className="w-wrap">
        <SampleNote show={works.some((x) => x.isSample)}>Work marked “Sample” is made up. Real campaigns take its place.</SampleNote>
        <CampaignGrid works={works} empty={10} />
        <div className="w-hero-go w-after">
          <Cta href="/for-brands" side="brand">
            Plan a campaign
          </Cta>
          <Cta href="/for-influencers" side="creator">
            Be in the next one
          </Cta>
        </div>
      </div>
    </div>
  );
}
