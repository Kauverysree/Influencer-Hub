import { say } from "./say";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { PublicInfluencer } from "@/lib/public-people";
import { count } from "@/lib/format";
import type { PublicBrand } from "@/lib/site-data";
import { PickButton } from "@/components/site";
import type { PublicWork } from "@/components/site-parts";
import { Sample, Shot } from "./shot";

export const first = (name: string) => name.split(" ")[0];
/** The side of the business a button or a page belongs to. Brands speak in the plain typeface, influencers in the serif. */
export type Side = "brand" | "creator";
export function Cta({ href, children, side, look = "full" }: { href: string; children: ReactNode; side?: Side; look?: "full" | "line" }) {
  return (
    <Link href={href} className={`w-btn ${side ? `w-btn-${side}` : ""} ${look === "line" ? "w-btn-line" : ""}`}>
      {children}
    </Link>
  );
}
export const More = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="w-more">
    {children}
  </Link>
);
export function Head({ title, children, side, more }: { title: ReactNode; children?: ReactNode; side?: Side; more?: ReactNode }) {
  return (
    <header className="w-head" data-r="up">
      <div>
        <h2 className={`w-h2 ${side ? `w-${side}` : ""}`}>{say(title)}</h2>
        {children && <p className="w-lead">{children}</p>}
      </div>
      {more && <div className="w-head-more">{more}</div>}
    </header>
  );
}
export const InstaMark = () => (
  <svg className="w-insta" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4.1" />
    <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
  </svg>
);

/** One influencer, as a photo with a caption, the way a magazine would print it. */
export function PersonCard({
  p,
  n,
  ratio,
  size = "",
  eager,
  ask,
  as: H = "h3",
}: {
  p: PublicInfluencer;
  n: number;
  ratio?: string;
  size?: string;
  eager?: boolean;
  ask: boolean;
  as?: "h2" | "h3";
}) {
  const insta = p.instagram,
    facts = [p.followers > 0 && `${count(p.followers)} followers`, p.engagement > 0 && `${p.engagement}% engagement`].filter(Boolean);
  return (
    <article className={`w-person ${size}`}>
      <div className="w-person-photo">
        <Shot src={p.photo ?? p.cover} n={n} ratio={ratio} alt={p.name} eager={eager} still={eager} name={`person-${p.id}`} />
        {p.isSample && <Sample />}
        {ask && (
          <span className="w-person-pick">
            <PickButton id={p.id} name={p.name} />
          </span>
        )}
      </div>
      <div className="w-person-words">
        <H>
          <Link href={`/influencers/${p.slug}`} className="w-cover">
            {p.name}
          </Link>
          {p.verified && !p.isSample && (
            <span className="w-ok" title="Checked by our team">
              <BadgeCheck size={17} aria-hidden />
              <span className="sr-only">Checked by our team</span>
            </span>
          )}
        </H>
        {insta?.handle && (
          <p className="w-handle">
            <InstaMark />
            {insta.handle}
          </p>
        )}
        <p>{[p.niches.map((n) => n.name).join(", "), p.city].filter(Boolean).join(" in ")}</p>
        <p className={facts.length ? "num" : "w-missing"}>{facts.join(", ") || "Follower count not added yet"}</p>
        {(insta?.url || ask) && (
          <p className="w-person-go">
            {ask && <Link href={`/request?with=${p.id}`}>Collaborate</Link>}
            {insta?.url &&
              (p.isSample ? (
                <span>Instagram link off</span>
              ) : (
                <a href={insta.url} target="_blank" rel="noopener noreferrer nofollow">
                  View Instagram profile
                </a>
              ))}
          </p>
        )}
      </div>
    </article>
  );
}
/** Keeps the shape of the page while the office has not added anyone. It never pretends to be a person. */
export const EmptyPerson = ({ n, ratio, size = "" }: { n: number; ratio?: string; size?: string }) => (
  <article className={`w-person ${size}`}>
    <div className="w-person-photo">
      <Shot n={n} ratio={ratio} />
    </div>
    <div className="w-person-words">
      <h3 className="w-missing">Influencer name</h3>
      <p className="w-missing">Instagram name, category and city</p>
    </div>
  </article>
);

/** The logo of a brand, or its first letters until the office adds one. */
const Logo = ({ b }: { b: PublicBrand }) => (
  <span className="s-logo" aria-hidden>
    {b.logo ? (
      <img src={b.logo} alt="" loading="lazy" />
    ) : (
      b.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    )}
  </span>
);
export function BrandWall({ brands, least = 6 }: { brands: PublicBrand[]; least?: number }) {
  return (
    <ul className="w-brands" data-r="group">
      {brands.map((b) => (
        <li key={b.id}>
          <Logo b={b} />
          <span className="w-brand-name">{b.name}</span>
          <small>{[b.industry, b.isSample && "sample"].filter(Boolean).join(", ")}</small>
        </li>
      ))}
      {Array.from({ length: Math.max(0, least - brands.length) }, (_, i) => (
        <li key={`e${i}`} className="w-brand-empty">
          <span>Partner logo goes here</span>
        </li>
      ))}
    </ul>
  );
}
/** Every brand on a strip that moves from left to right without an end. It is read out once, and it waits under the pointer. */
export function BrandStrip({ brands }: { brands: PublicBrand[] }) {
  const times = Math.max(1, Math.ceil(12 / brands.length)),
    row = Array.from({ length: times }, () => brands).flat();
  return (
    <div className="s-strip">
      <div className="s-strip-run" style={{ "--time": `${row.length * 5}s` } as CSSProperties}>
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy === 1 || undefined}>
            {row.map((b, i) => (
              <li key={i} className="s-chip" {...(i >= brands.length ? { "data-again": "", "aria-hidden": true } : {})}>
                <Logo b={b} />
                {b.name}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
const PLATES = [
  { size: "w-p1", ratio: "4 / 5" },
  { size: "w-p2", ratio: "3 / 2" },
  { size: "w-p3", ratio: "4 / 5" },
  { size: "w-p4", ratio: "16 / 10" },
  { size: "w-p5", ratio: "1 / 1", product: true },
];
/** Finished work, laid out like a spread. The pattern repeats every five pieces. */
export function CampaignGrid({ works, empty = 5 }: { works: PublicWork[]; empty?: number }) {
  const plate = (i: number) => PLATES[i % PLATES.length];
  return (
    <div className="w-plates">
      {works.map((w, i) => {
        const p = plate(i);
        return (
          <article key={w.id} className={`w-plate ${p.size}`}>
            <div className="w-person-photo">
              <Shot
                src={w.image}
                kind={p.product ? "product" : "campaign"}
                n={i + Math.floor(i / 5)}
                ratio={p.ratio}
                alt={w.title}
                label="Campaign photo"
              />
              {w.isSample && <Sample />}
            </div>
            <h3>
              <Link href={`/influencers/${w.slug}`} className="w-cover">
                {w.title}
              </Link>
            </h3>
            <p>
              {w.name}
              {w.brandName && ` for ${w.brandName}`}
            </p>
            <p className="w-dim">{[w.work || w.platform, w.views > 0 && `${count(w.views)} views`].filter(Boolean).join(", ")}</p>
          </article>
        );
      })}
      {!works.length &&
        Array.from({ length: empty }, (_, i) => {
          const p = plate(i);
          return (
            <article key={i} className={`w-plate ${p.size}`}>
              <div className="w-person-photo">
                <Shot kind={p.product ? "product" : "campaign"} n={i + Math.floor(i / 5)} ratio={p.ratio} />
              </div>
              <h3 className="w-dim">Campaign name</h3>
              <p className="w-dim">Influencer and brand</p>
            </article>
          );
        })}
    </div>
  );
}
const LANES = [
  ["Brand", /brand/i],
  ["Our team", /team|office|we/i],
  ["Influencers", /influencer|creator/i],
] as const;
/** Three lanes, one for each side and one for the team between them. A step sits in the lanes of the people who do it. */
export function HowWeWork({ steps }: { steps: string[] }) {
  const list = steps.map((x) => {
    const m = /^([^:]{3,40}):\s*(.+)$/.exec(x),
      who = LANES.map(([, r]) => !!m && r.test(m[1]));
    return { text: m?.[2] ?? x, on: who.some(Boolean) ? who : [false, true, false] };
  });
  return (
    <div className="w-lanes">
      <div className="w-lanes-top" aria-hidden>
        {LANES.map(([l]) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <ol>
        {list.map((s, i) => {
          const from = s.on.indexOf(true),
            to = s.on.lastIndexOf(true);
          return (
            <li key={i} data-r="up" style={{ gridColumn: `${from + 1} / ${to + 2}` }} className={`w-lane-${from}${to}`}>
              <b>{i + 1}</b>
              <div>
                <small>
                  {LANES.filter((_, k) => s.on[k])
                    .map(([l], j) => (j ? l.toLowerCase() : l))
                    .join(", ")
                    .replace(/, ([^,]*)$/, " and $1")}
                </small>
                <p>{s.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
export function WhyUs({ brands, creators }: { brands: string[]; creators: string[] }) {
  return (
    <div className="w-why">
      <div className="w-why-brand">
        <div>
          <h3 className="w-h3 w-brand">For brands</h3>
          <ul data-r="group">
            {brands.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <Cta href="/for-brands" side="brand">
            See how we help brands
          </Cta>
        </div>
      </div>
      <div className="w-why-creator">
        <div>
          <h3 className="w-h3 w-creator">For influencers</h3>
          <ul data-r="group">
            {creators.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <Cta href="/for-influencers" side="creator">
            See how we help influencers
          </Cta>
        </div>
      </div>
    </div>
  );
}
