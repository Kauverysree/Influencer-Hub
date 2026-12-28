import { say } from "@/components/web/say";
import { needWebsite } from "@/lib/site-nav";
import { Cta, Head, HowWeWork } from "@/components/web/parts";
import { Shot } from "@/components/web/shot";
export const metadata = { title: "About us", description: "Who stands between the brand and the influencer, and how we look after both." };
export default async function Page() {
  const { website: w } = await needWebsite(),
    [lead, ...rest] = w.aboutText.split(/\n\s*\n/);
  return (
    <>
      <header className="w-wrap w-title">
        <h1 className="w-h1">{say(w.aboutTitle)}</h1>
        <div>
          <p className="w-lead">{lead}</p>
        </div>
      </header>
      <section className="w-wrap">
        <Shot src={w.picTeam} kind="team" ratio="2 / 1" eager still />
      </section>
      <section className="w-wrap w-part w-two">
        <div>
          {rest.length > 0 && (
            <div className="w-prose" data-r="up">
              {rest.map((x) => (
                <p key={x}>{x}</p>
              ))}
            </div>
          )}
          {w.aboutPoints.length > 0 && (
            <ul className="w-points" data-r="group">
              {w.aboutPoints.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </div>
        <Shot src={w.picLife} kind="life" ratio="1 / 1" />
      </section>
      {w.showHow && w.steps.length > 0 && (
        <section className="w-wrap w-part">
          <Head title="How *we work*" />
          <HowWeWork steps={w.steps} />
        </section>
      )}
      <section className="w-wrap w-part w-ends">
        <Cta href="/contact?for=brand" side="brand">
          I&rsquo;m a brand
        </Cta>
        <Cta href="/contact?for=influencer" side="creator">
          I&rsquo;m an influencer
        </Cta>
      </section>
    </>
  );
}
