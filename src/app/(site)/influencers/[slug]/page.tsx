import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { schema as t } from "@/db";
import { instagramUrl, isPublic, publicInfluencers, publicPeople } from "@/lib/public-people";
import { count } from "@/lib/format";
import { profileOf } from "@/lib/profile";
import { getSettings } from "@/lib/settings";
import { getMe } from "@/lib/session";
import { inOrder } from "@/lib/site-data";
import { PickBar, PickButton } from "@/components/site";
import { CampaignGrid, Cta, first, Head, InstaMark, PersonCard } from "@/components/web/parts";
import { Sample, Shot } from "@/components/web/shot";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await publicInfluencers(and(isPublic, eq(t.influencers.slug, slug))))[0];
export async function generateMetadata({ params }: Props) {
  const p = await find((await params).slug);
  return p ? { title: p.name, description: p.tagline } : {};
}
const Row = ({ k, v }: { k: string; v?: string }) => (
  <div>
    <dt>{k}</dt>
    <dd className={v ? "" : "w-missing"}>{v || "Not added yet"}</dd>
  </div>
);
export default async function Page({ params }: Props) {
  const s = await getSettings(),
    { slug } = await params;
  if (!s.modules.website) redirect((await getMe())?.portal === "brand" ? `/partner/influencers/${slug}` : "/login");
  const row = await find(slug),
    p = row && (await profileOf(row.id, "public"));
  if (!p) notFound();
  const w = s.website,
    ask = s.modules.requests,
    me = first(p.name),
    insta = row.instagram,
    women = p.audience.women;
  const like = inOrder(await publicPeople())
    .filter((x) => x.id !== p.id && x.nicheIds.some((n) => row.nicheIds.includes(n)))
    .slice(0, 4);
  return (
    <>
      <section className="w-wrap w-profile">
        <div className="w-profile-photo">
          <Shot src={p.photo ?? p.cover} n={p.id} alt={p.name} eager still name={`person-${p.id}`} />
          {p.isSample && <Sample />}
        </div>
        <div className="w-profile-words">
          <div className="w-profile-name">
            <h1 className="w-h1 w-creator">{p.name}</h1>
            {p.verified && !p.isSample && (
              <span className="w-ok" title="Checked by our team">
                <BadgeCheck size={26} aria-hidden />
                <span className="sr-only">Checked by our team</span>
              </span>
            )}
          </div>
          {p.tagline && <p className="w-lead">{p.tagline}</p>}
          <p className="w-profile-tags">
            {p.niches.map((n, i) => (
              <Link key={n} href={`/influencers?niche=${row.nicheIds[i]}`}>
                {n}
              </Link>
            ))}
          </p>
          <div className="w-hero-go">
            {ask && (
              <Cta href={`/request?with=${p.id}`} side="creator">
                Collaborate with {me}
              </Cta>
            )}
            {insta?.url && !p.isSample && (
              <a className="w-btn w-btn-line" href={insta.url} target="_blank" rel="noopener noreferrer nofollow">
                <InstaMark />
                View Instagram profile
              </a>
            )}
            {ask && <PickButton id={p.id} name={p.name} big />}
          </div>
          <dl className="w-facts">
            {w.showFollowers && <Row k="Followers" v={p.followers ? count(p.followers) : ""} />}
            {w.showEngagement && <Row k="Average engagement" v={p.engagement ? `${p.engagement}%` : ""} />}
            {w.showCity && <Row k="Based in" v={p.city} />}
            {w.showLanguages && <Row k="Languages" v={p.languages.join(", ")} />}
          </dl>
          <section>
            <h2 className="w-h3">About {me}</h2>
            {p.bio ? <p className="whitespace-pre-line">{p.bio}</p> : <p className="w-missing">No introduction yet.</p>}
            {p.extra.length > 0 && (
              <dl className="w-facts w-facts-small">
                {p.extra.map(([k, v]) => (
                  <Row key={k} k={k} v={v} />
                ))}
              </dl>
            )}
          </section>
          {p.socials.length > 0 && (
            <section>
              <h2 className="w-h3">Where to find {me}</h2>
              <ul className="w-socials">
                {p.socials.map((x) => {
                  const url = p.isSample ? "" : x.url || (x.platform === "Instagram" && x.handle ? instagramUrl(x.handle) : "");
                  return (
                    <li key={x.id}>
                      <b>{x.platform}</b>
                      <span>
                        {url ? (
                          <a className="w-more" href={url} target="_blank" rel="noopener noreferrer nofollow">
                            {x.handle || "Open"}
                          </a>
                        ) : (
                          x.handle
                        )}
                      </span>
                      <span className="num">
                        {[
                          x.followers > 0 && `${count(x.followers)} followers`,
                          x.avgViews > 0 && `${count(x.avgViews)} usual views`,
                          x.engagement > 0 && `${Math.round(x.engagement * 10) / 10}% engagement`,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <section>
            <h2 className="w-h3">Who follows {me}</h2>
            <dl className="w-facts w-facts-small">
              <Row k="Women and men" v={women === null ? "" : `${women}% women, ${100 - women}% men`} />
              <Row k="Main age group" v={p.audience.age} />
              <Row k="Top places" v={p.audience.places} />
            </dl>
          </section>
          <section>
            <h2 className="w-h3">Working together</h2>
            <dl className="w-facts w-facts-small">
              <Row k="Open to" v={p.prefs.openTo.join(", ")} />
              <Row k="Travels for shoots" v={p.prefs.travels ? "Yes" : "No"} />
              {p.prefs.avoids && <Row k="Will not promote" v={p.prefs.avoids} />}
              {!!p.prefs.noticeDays && <Row k="Notice needed" v={`${p.prefs.noticeDays} days`} />}
              <Row k="Price" v="Ask us. We check the dates and give you a price for the exact work." />
            </dl>
          </section>
        </div>
      </section>
      <section className="w-night w-part">
        <div className="w-wrap">
          <Head title={`Work by ${me}`} side="creator" />
          {p.works.length ? <CampaignGrid works={p.works} /> : <p className="w-missing">No past work added yet.</p>}
        </div>
      </section>
      {like.length > 0 && (
        <section className="w-wrap w-part">
          <Head title="People who make *similar things*" />
          <div className="w-people w-people-row">
            {like.map((x) => (
              <PersonCard key={x.id} p={x} n={x.id} ask={ask} />
            ))}
          </div>
        </section>
      )}
      {ask && <PickBar href="/request" />}
    </>
  );
}
