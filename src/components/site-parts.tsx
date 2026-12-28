import Link from "next/link";
import type { PublicInfluencer } from "@/lib/public-people";
import { count } from "@/lib/format";
import { Avatar, CoverBand, plainFill, Verified } from "./avatar";
import { PickButton } from "./site";

/** One influencer in a grid: who they are, what they post about, and their reach. */
export function InfluencerCard({
  p,
  href,
  eager,
  pick = true,
  as: H = "h2",
}: {
  p: PublicInfluencer;
  href?: string;
  eager?: boolean;
  pick?: boolean;
  /** the heading level that fits the page around it */ as?: "h2" | "h3";
}) {
  return (
    <article className="panel relative flex flex-col overflow-hidden hover:border-[#c3c7d3]">
      <CoverBand name={p.name} cover={p.cover} className="h-20 md:h-24" />
      <div className="flex flex-1 flex-col px-3.5 pb-3.5 md:px-4 md:pb-4">
        <div className="-mt-9">
          <Avatar name={p.name} photo={p.photo} size={72} ring eager={eager} />
        </div>
        <H className="mt-2 flex items-center gap-1 leading-tight">
          <Link href={href ?? `/influencers/${p.slug}`} className="title text-[1.0625rem] after:absolute after:inset-0 hover:underline">
            {p.name}
          </Link>
          {p.verified && <Verified size={16} />}
        </H>
        <p className="mt-0.5 text-[0.875rem] text-soft">{[p.niches.map((n) => n.name).join(", "), p.city].filter(Boolean).join(" in ")}</p>
        {(p.followers > 0 || p.engagement > 0) && (
          <p className="num mt-auto flex flex-wrap gap-x-4 pt-3 text-[0.875rem]">
            {p.followers > 0 && (
              <span>
                <b className="font-semibold">{count(p.followers)}</b> followers
              </span>
            )}
            {p.engagement > 0 && (
              <span className="max-sm:hidden">
                <b className="font-semibold">{p.engagement}%</b> engagement
              </span>
            )}
          </p>
        )}
      </div>
      {pick && (
        <div className="absolute right-3 top-3 z-10">
          <PickButton id={p.id} name={p.name} />
        </div>
      )}
    </article>
  );
}
export type PublicWork = {
  id: number;
  title: string;
  brandName: string;
  image: string | null;
  url: string;
  views: number;
  platform: string;
  name: string;
  slug: string;
  work?: string;
  isSample?: boolean;
};
export function WorkCard({ w, showName = true, profile }: { w: PublicWork; showName?: boolean; profile?: string }) {
  const body = (
    <>
      <div className="grid aspect-[16/10] place-items-center overflow-hidden rounded-lg" style={plainFill(w.name)}>
        {w.image ? (
          <img src={w.image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <p className="px-3 text-center">
            {w.views > 0 ? (
              <>
                <span className="title num block text-xl leading-tight">{count(w.views)}</span>
                <span className="text-[0.875rem]">views{w.platform && ` on ${w.platform}`}</span>
              </>
            ) : (
              w.platform
            )}
          </p>
        )}
      </div>
      <h3 className="mt-2 font-medium leading-snug group-hover:underline">{w.title}</h3>
      <p className="text-[0.875rem] text-soft">
        {[showName && w.name, w.brandName && `for ${w.brandName}`].filter(Boolean).join(" ")}
        {w.image && w.views > 0 && (
          <span className="num">
            {(showName || w.brandName) && ", "}
            {count(w.views)} views
          </span>
        )}
      </p>
    </>
  );
  return w.url ? (
    <a href={w.url} target="_blank" rel="noopener noreferrer nofollow" className="group block">
      {body}
    </a>
  ) : showName ? (
    <Link href={profile ?? `/influencers/${w.slug}`} className="group block">
      {body}
    </Link>
  ) : (
    <div>{body}</div>
  );
}
