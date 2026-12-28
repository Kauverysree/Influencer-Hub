import Link from "next/link";
import { publicPeople } from "@/lib/public-people";
import { categories, inOrder } from "@/lib/site-data";
import { needWebsite } from "@/lib/site-nav";
import { OneForm } from "@/components/web/closing";
import { Cta, EmptyPerson, Head, More, PersonCard } from "@/components/web/parts";
import { SampleNote, Shot } from "@/components/web/shot";
export const metadata = {
  title: "For brands",
  description: "Find influencers who suit your product. We shortlist them, agree the work and manage the campaign for you.",
};
const KINDS = [
  ["Brand awareness", "Several creators talk about you in the same weeks, so new people hear your name more than once."],
  ["Product promotions", "A creator uses your product and shows it to people who already trust them."],
  ["UGC collaborations", "Creators make photos and videos that you can use on your own pages."],
  ["Sponsored content", "A reel, a story or a video made for you and clearly marked as paid."],
];
const DO = [
  ["Shortlisting", "You get a short list with the reasons, not a long list to search through."],
  ["Campaign coordination", "We speak to every creator, agree dates and keep the plan in one place."],
  ["Campaign execution", "You see each post and approve it. We ask for the changes."],
  ["Performance tracking", "We share views and engagement wherever the platform gives them."],
];
export default async function Page() {
  const s = await needWebsite(),
    people = inOrder(await publicPeople()),
    cats = await categories(people),
    show = people.slice(0, 4);
  return (
    <>
      <section className="w-bhero">
        <div className="w-wrap">
          <h1 className="w-h1 w-brand">
            Find the right creators. Build powerful <em>brand connections.</em>
          </h1>
          <div>
            <p className="w-lead">
              Tell us what you sell and who should hear about it. We find the influencers, agree the work with them and manage the campaign.
            </p>
            <Cta href="#enquiry" side="brand">
              Partner with us
            </Cta>
          </div>
        </div>
        <Shot src={s.website.picBrands} kind="campaign" n={1} ratio="21 / 9" eager still />
      </section>
      <section className="w-wrap w-part">
        <Head title="Choose a *category*" side="brand" more={<More href="/influencers">Search all influencers</More>}>
          Every category opens the influencers in it.
        </Head>
        <ul className="w-catlist" data-r="group">
          {cats.map((c) => (
            <li key={c.id}>
              <Link href={`/influencers?niche=${c.id}`}>
                <span>{c.name}</span>
                <small className="num">{c.total || "None yet"}</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="w-night w-part">
        <div className="w-wrap">
          <Head title="What we can run *for you*" side="brand" />
          <dl className="w-kinds">
            {KINDS.map(([a, b]) => (
              <div key={a} data-r="up">
                <dt className="w-brand">{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="w-wrap w-part w-two">
        <div>
          <Head title="You decide. *We do the legwork.*" side="brand" />
          <dl className="w-list" data-r="group">
            {DO.map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Shot kind="product" n={1} />
      </section>
      <section className="w-wrap w-part">
        <Head title="Some of the people *you could work with*" side="brand" more={<More href="/influencers">See everyone</More>} />
        <div className="w-people w-people-row">
          {[0, 1, 2, 3].map((i) =>
            show[i] ? <PersonCard key={show[i].id} p={show[i]} n={show[i].id} ask={s.modules.requests} /> : <EmptyPerson key={i} n={i} />,
          )}
        </div>
        <SampleNote show={show.some((p) => p.isSample)}>Profiles marked “Sample” are made up to show how this page works.</SampleNote>
      </section>
      <OneForm kind="brand" title="Let's build *your next campaign.*">
        Give us the outline. We call you, ask what is missing and come back with names.
      </OneForm>
    </>
  );
}
