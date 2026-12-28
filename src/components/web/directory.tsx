import Link from "next/link";
import { ViewTransition } from "react";
import type { PublicInfluencer } from "@/lib/public-people";
import { plural } from "@/lib/format";
import { findInfluencers } from "@/lib/find";
import { categories, inOrder } from "@/lib/site-data";
import { getSettings } from "@/lib/settings";
import { paged, Pager } from "@/components/bits";
import { PickBar } from "@/components/site";
import { Filters } from "@/components/ui";
import { Cta, EmptyPerson, PersonCard } from "./parts";
import { SampleNote } from "./shot";

const PLATES = [
  ["w-g5", "4 / 5"],
  ["w-g4", "1 / 1"],
  ["w-g3", "3 / 4"],
  ["w-g3", "3 / 4"],
  ["w-g4", "4 / 5"],
  ["w-g5", "1 / 1"],
] as const;
/** The influencer list with search, categories and filters. The Instagram page is the same list with Instagram numbers. */
export async function Directory({
  all,
  q,
  path,
  skip = [],
}: {
  all: PublicInfluencer[];
  q: Record<string, string>;
  path: string;
  skip?: string[];
}) {
  const s = await getSettings(),
    { list, selects } = await findInfluencers(inOrder(all), q),
    at = paged(list, q, 24),
    ask = s.modules.requests;
  const cats = await categories(all),
    to = (id?: number) => {
      const p = new URLSearchParams(Object.entries(q).filter(([k, v]) => v && k !== "niche" && k !== "page"));
      if (id) p.set("niche", String(id));
      return `${path}${p.size ? `?${p}` : ""}`;
    };
  const now = cats.find((c) => String(c.id) === q.niche);
  return (
    <div className="w-wrap w-dir">
      <nav className="w-cats" aria-label="Categories">
        <Link href={to()} scroll={false} aria-current={now ? undefined : "true"}>
          Everyone
        </Link>
        {cats.map((c) => (
          <Link
            key={c.id}
            href={to(c.id)}
            scroll={false}
            aria-current={now?.id === c.id ? "true" : undefined}
            className={c.total ? "" : "w-none"}
          >
            {c.name}
          </Link>
        ))}
      </nav>
      <Filters
        search="Search by name, category or city"
        selects={selects.filter((x) => x.name !== "niche" && !skip.includes(x.name))}
        about="Influencers"
      />
      <p className="w-count" aria-live="polite">
        {list.length ? plural(list.length, "influencer") : ""}
      </p>
      <SampleNote show={at.rows.some((p) => p.isSample)}>
        Profiles marked “Sample” are made up to show how this page works. Their Instagram links are switched off, and they go away when the
        sample data is removed.
      </SampleNote>
      {at.total ? (
        <>
          <div className="w-people w-people-all">
            {at.rows.map((p, i) => {
              const [size, ratio] = PLATES[i % PLATES.length];
              return (
                <ViewTransition key={p.id} name={`card-${p.id}`} default="w-card" share="none">
                  <div className={size}>
                    <PersonCard p={p} n={p.id} ratio={ratio} eager={i < 3} ask={ask} as="h2" />
                  </div>
                </ViewTransition>
              );
            })}
          </div>
          <Pager at={at} path={path} q={q} />
        </>
      ) : all.length ? (
        <div className="w-nobody">
          <h2 className="w-h3">{now && !now.total ? `Nobody in ${now.name} yet` : "Nobody matches all of these filters"}</h2>
          <p>{ask ? "Tell us who you are looking for. We know more creators than we show here." : "Try fewer filters."}</p>
          {ask && <Cta href="/contact?for=brand">Tell us what you need</Cta>}
        </div>
      ) : (
        <div className="w-people w-people-all">
          {PLATES.map(([size, ratio], i) => (
            <div key={i} className={size}>
              <EmptyPerson n={i} ratio={ratio} />
            </div>
          ))}
        </div>
      )}
      {ask && <PickBar href="/request" />}
    </div>
  );
}
