import { say } from "@/components/web/say";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { ChevronDown } from "lucide-react";
import { schema as t } from "@/db";
import { count } from "@/lib/format";
import { publicPeople } from "@/lib/public-people";
import { publicWork } from "@/lib/public-work";
import { categories, inOrder, publicBrands } from "@/lib/site-data";
import { needWebsite } from "@/lib/site-nav";
import { PickBar } from "@/components/site";
import { Closing } from "@/components/web/closing";
import { BrandStrip, CampaignGrid, Cta, EmptyPerson, Head, HowWeWork, More, PersonCard, WhyUs } from "@/components/web/parts";
import { HeroNote, PayPeek, PickPeek, PostPeek, RequestPeek, TalkPeek } from "@/components/web/peek";
import { Sample, SampleNote, Shot } from "@/components/web/shot";
import { Tabs } from "@/components/web/tabs";

const SIDES = [
  { id: "brand", name: "I’m a brand" },
  { id: "influencer", name: "I’m an influencer" },
];
const INSIDE = [
  { id: "list", name: "Your list", line: "Add the people you like while you look around. No login needed.", show: <PickPeek /> },
  {
    id: "request",
    name: "One request",
    line: "Send your list once. We ask each influencer and you see every answer in one place.",
    show: <RequestPeek />,
  },
  {
    id: "talk",
    name: "Messages",
    line: "You always talk to our office. We check with the other side and come back with the answer.",
    show: <TalkPeek />,
  },
  {
    id: "post",
    name: "Post approval",
    line: "We check each post first. Then the brand approves it or asks for a change.",
    show: <PostPeek />,
  },
  {
    id: "pay",
    name: "Payment record",
    line: "Each side sees what is paid and what is due. No money moves through this website.",
    show: <PayPeek />,
  },
];
const ASKED = [
  ["Does it cost anything to ask?", "No. Send a request, and we come back with people and a price. You decide after that."],
  [
    "Can a brand talk to the influencer directly?",
    "Everything goes through our office. We pass messages both ways, so both sides always have the same answer.",
  ],
  ["How do I join as an influencer?", "Fill in the influencer form on this page. We look at every profile ourselves and call you."],
  ["Who can see my phone number and my price?", "Only our office. They are never shown on the website or to a brand."],
  ["Do I pay on this website?", "No. The app only keeps a record of what is due and what is paid. It never asks for bank or card details."],
] as const;
const ARC = [3, 1, 0, 2, 4];

export default async function Home() {
  const s = await needWebsite(),
    w = s.website,
    ask = s.modules.requests;
  const people = inOrder(await publicPeople()),
    show = people.slice(0, 8),
    cats = (await categories(people)).slice(0, 10);
  const brands = w.showBrands ? await publicBrands() : [],
    works = w.showWork ? await publicWork(eq(t.works.featured, true), 5) : [],
    pics = [w.picHero3, w.picHero2, w.picHero1, w.picHero4, ""];
  return (
    <>
      <section className="s-hero">
        <Tabs label="Who are you?" tabs={SIDES} className="s-hero-tabs">
          <h1>
            <span data-panel="brand" className="w-brand">
              {say(w.brandLine)}
            </span>
            <span data-panel="influencer" className="w-creator">
              {say(w.creatorLine)}
            </span>
          </h1>
          <div data-panel="brand" className="s-hero-words">
            <p>Pick the people you like. We agree the work, the dates and the price with them, and stay until the posts are up.</p>
            <div className="s-go">
              <Cta href="/influencers" side="brand">
                Find influencers
              </Cta>
              <Cta href="/for-brands" look="line">
                How we help brands
              </Cta>
            </div>
          </div>
          <div data-panel="influencer" className="s-hero-words">
            <p>We bring you brand work that suits what you make, do the talking and keep track of your payments. You say yes or no.</p>
            <div className="s-go">
              <Cta href="/for-influencers" side="creator">
                Join our network
              </Cta>
              <Cta href="#how" look="line">
                See how it works
              </Cta>
            </div>
          </div>
          <div className="s-arc">
            {ARC.map((k, i) => {
              const p = people[k];
              return (
                <div key={k} className={`s-arc-${i}`}>
                  {p ? (
                    <Link href={`/influencers/${p.slug}`} className="s-pic">
                      <Shot src={p.photo ?? p.cover ?? pics[i]} n={p.id} ratio="3 / 4" alt="" eager quiet still name={`hero-${p.id}`} />
                      {p.isSample && <Sample />}
                      <span className="s-tag">
                        <b>{p.name}</b>
                        {p.followers > 0 && (
                          <span className="num">
                            {count(p.followers)}
                            <span className="sr-only"> followers</span>
                          </span>
                        )}
                      </span>
                    </Link>
                  ) : (
                    <Shot src={pics[i]} n={k} ratio="3 / 4" eager still />
                  )}
                </div>
              );
            })}
            <div data-panel="brand">
              <HeroNote who="brand" />
            </div>
            <div data-panel="influencer">
              <HeroNote who="influencer" />
            </div>
          </div>
        </Tabs>
      </section>

      {w.showBrands && (
        <section className="w-wrap s-brands">
          <h2>Trusted by brands. Powered by creators.</h2>
          {brands.length ? (
            <BrandStrip brands={brands} />
          ) : (
            <ul>
              {[0, 1, 2, 3, 4].map((i) => (
                <li key={i} className="w-missing">
                  Partner logo goes here
                </li>
              ))}
            </ul>
          )}
          {brands.some((b) => b.isSample) && (
            <p>
              These names are made up. Your real partners take their place.{" "}
              <Link href="/brands" className="w-more">
                See all brands
              </Link>
            </p>
          )}
        </section>
      )}

      {ask && (
        <section className="w-wrap w-part" id="inside">
          <Head title="What happens after you *press send*">
            These are pieces of the app that brands and influencers use with us. The names and dates in them are examples.
          </Head>
          <Tabs label="Parts of the app" tabs={INSIDE.map(({ id, name }) => ({ id, name }))} className="s-inside">
            <div className="s-stage">
              {INSIDE.map((x) => (
                <div key={x.id} data-panel={x.id}>
                  {x.show}
                  <p>{x.line}</p>
                </div>
              ))}
            </div>
          </Tabs>
        </section>
      )}

      {w.showFeatured && (
        <section className="w-wrap w-part">
          <Head
            title="Discover our *influencers*"
            more={
              <>
                <More href="/instagram-influencers">Instagram influencers</More>
                <More href="/influencers">See everyone</More>
              </>
            }
          >
            People we know and speak to, sorted by what they make.
          </Head>
          <nav className="w-cats" aria-label="Categories">
            {cats.map((c) => (
              <Link key={c.id} href={`/influencers?niche=${c.id}`} className={c.total ? "" : "w-none"}>
                {c.name}
              </Link>
            ))}
          </nav>
          <div className="w-people w-people-row">
            {show.length
              ? show.map((p) => <PersonCard key={p.id} p={p} n={p.id} ask={ask} />)
              : [0, 1, 2, 3].map((i) => <EmptyPerson key={i} n={i} />)}
          </div>
          <SampleNote show={show.some((p) => p.isSample)}>Profiles marked “Sample” are made up to show how this page works.</SampleNote>
        </section>
      )}

      {w.showHow && w.steps.length > 0 && (
        <section className="w-wrap w-part" id="how">
          <Head title="How *we work*">
            We stand between the brand and the influencer from the first call to the last post, and we manage every step.
          </Head>
          <HowWeWork steps={w.steps} />
        </section>
      )}

      {w.showWork && (
        <section className="w-night w-part">
          <div className="w-wrap">
            <Head title="Campaigns and *collaborations*" more={<More href="/campaigns">See all campaigns</More>}>
              Work that creators on our list have made with brands.
            </Head>
            <CampaignGrid works={works} />
            <SampleNote show={works.some((x) => x.isSample)}>Work marked “Sample” is made up. Real campaigns take its place.</SampleNote>
          </div>
        </section>
      )}

      {w.showWhy && (
        <section className="w-wrap w-part">
          <h2 className="sr-only">Why choose us</h2>
          <WhyUs brands={w.whyBrands} creators={w.whyCreators} />
        </section>
      )}

      {w.showAbout && (
        <section className="w-wrap w-part w-about">
          <div className="w-about-photo">
            <Shot src={w.picTeam} kind="team" ratio="3 / 2" />
          </div>
          <div data-r="up">
            <h2 className="w-h2">{say(w.aboutTitle)}</h2>
            <p className="w-lead">{w.aboutText.split(/\n\s*\n/)[0]}</p>
            <More href="/about">More about us</More>
          </div>
        </section>
      )}

      <section className="w-wrap w-part s-asked">
        <h2 className="w-h2">
          Questions <em>people ask us</em>
        </h2>
        <div>
          {ASKED.map(([q, a]) => (
            <details key={q} name="asked">
              <summary>
                {q}
                <ChevronDown size={20} aria-hidden />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <Closing title={w.closing} />
      {ask && <PickBar href="/request" />}
    </>
  );
}
