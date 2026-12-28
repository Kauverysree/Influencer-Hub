import type { ReactNode } from "react";
import type { ProfileData } from "@/lib/profile";
import { count, rupees } from "@/lib/format";
import { Avatar, CoverBand, Verified } from "./avatar";
import { Badge, Empty, Facts, Panel, statusTone } from "./bits";
import { WorkCard } from "./site-parts";

/** The profile page. The office, the influencer and brands all see this same page; what each may know was decided in lib/profile. */
export function ProfileView({ p, actions, viewer }: { p: ProfileData; actions?: ReactNode; viewer: "public" | "own" | "office" }) {
  const first = p.name.split(" ")[0],
    men = p.audience.women === null ? null : 100 - p.audience.women,
    reach = p.socials.some((x) => x.followers),
    views = p.socials.some((x) => x.avgViews || x.engagement);
  return (
    <div className="space-y-4">
      <section className="panel overflow-hidden">
        <CoverBand name={p.name} cover={p.cover} />
        <div className="px-4 pb-5 md:px-6">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:-mt-14">
            <Avatar name={p.name} photo={p.photo} size={112} ring eager />
            {actions && <div className="flex flex-wrap gap-2 md:pb-1">{actions}</div>}
          </div>
          <h1 className="title mt-3 flex flex-wrap items-center gap-x-2 text-[1.625rem] leading-tight">
            {p.name}
            {p.verified && <Verified size={22} />}
            {viewer !== "public" && (
              <span className="font-normal">
                <Badge color={statusTone(p.status)}>
                  {p.status === "active"
                    ? p.visible
                      ? "Active"
                      : "Active, hidden from brands"
                    : p.status === "pending"
                      ? "Waiting for approval"
                      : "Inactive"}
                </Badge>
              </span>
            )}
          </h1>
          <p className="text-soft">
            @{p.slug}
            {p.city && `, ${p.city}`}
          </p>
          {p.tagline && <p className="mt-2 text-[1.0625rem]">{p.tagline}</p>}
          {p.niches.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Niches">
              {p.niches.map((n) => (
                <li key={n}>
                  <Badge color="#3a3c4e">{n}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        <dl className="grid grid-cols-3 border-t border-line">
          {(
            [
              ["Followers", p.followers ? count(p.followers) : ""],
              ["Average engagement", p.engagement ? `${p.engagement}%` : ""],
              ["Past campaigns", p.works.length ? String(p.works.length) : ""],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="border-r border-line px-4 py-3 last:border-r-0 md:px-6">
                <dd className="title num text-lg">{v}</dd>
                <dt className="text-[0.875rem] text-soft">{k}</dt>
              </div>
            ))}
        </dl>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="space-y-4">
          <Panel title="About">
            {p.bio ? (
              <p className="max-w-[68ch] whitespace-pre-line">{p.bio}</p>
            ) : (
              <p className="text-soft">{viewer === "own" ? "Tell brands who you are and what you post about." : "No introduction yet."}</p>
            )}
            {(p.languages.length > 0 || p.extra.length > 0) && (
              <div className="mt-4 border-t border-line pt-4">
                <Facts wide items={[["Languages", p.languages.join(", ")], ...p.extra]} />
              </div>
            )}
          </Panel>
          <Panel flush title="Social media">
            {p.socials.length ? (
              <table className="grid-table keep">
                <thead>
                  <tr>
                    <th>Platform</th>
                    {reach && <th className="right">Followers</th>}
                    {views && (
                      <>
                        <th className="right">Usual views</th>
                        <th className="right">Engage&shy;ment</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {p.socials.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <span className="font-medium">
                          {x.url ? (
                            <a className="link" href={x.url} target="_blank" rel="noopener noreferrer nofollow">
                              {x.platform}
                            </a>
                          ) : (
                            x.platform
                          )}
                        </span>
                        {x.handle && <span className="block break-all text-[0.875rem] text-soft">{x.handle}</span>}
                      </td>
                      {reach && <td className="right num">{count(x.followers)}</td>}
                      {views && (
                        <>
                          <td className="right num">{x.avgViews ? count(x.avgViews) : ""}</td>
                          <td className="right num">{x.engagement ? `${Math.round(x.engagement * 10) / 10}%` : ""}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty title="No accounts added yet" />
            )}
          </Panel>
          <Panel title="Past campaigns">
            {p.works.length ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
                {p.works.map((w) => (
                  <WorkCard key={w.id} w={w} showName={false} />
                ))}
              </div>
            ) : (
              <p className="text-soft">{viewer === "own" ? "Add two or three posts you are proud of." : "Nothing added yet."}</p>
            )}
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Audience">
            {p.audience.women !== null || p.audience.age || p.audience.places ? (
              <>
                {p.audience.women !== null && (
                  <>
                    <div aria-hidden className="o-bar flex h-2.5 gap-[3px]">
                      <span style={{ width: `${p.audience.women}%`, background: "#C6B2F3" }} />
                      <span style={{ width: `${men}%`, background: "#7CCFB4" }} />
                    </div>
                    <p className="mb-4 mt-2 flex justify-between">
                      <span>
                        <i aria-hidden className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#C6B2F3]" />
                        Women <b className="num font-semibold">{p.audience.women}%</b>
                      </span>
                      <span>
                        <i aria-hidden className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#7CCFB4]" />
                        Men <b className="num font-semibold">{men}%</b>
                      </span>
                    </p>
                  </>
                )}
                <Facts
                  items={[
                    ["Main age group", p.audience.age],
                    ["Top places", p.audience.places],
                  ]}
                />
              </>
            ) : (
              <p className="text-soft">Not added yet.</p>
            )}
          </Panel>
          <Panel title="Working together">
            <Facts
              items={[
                ["Open to", p.prefs.openTo.join(", ")],
                ["Travels for shoots", p.prefs.travels ? "Yes" : "No"],
                ["Products instead of payment", p.prefs.barter ? "Accepts" : "No"],
                ["Will not promote", p.prefs.avoids],
                ["Notice needed", p.prefs.noticeDays ? `${p.prefs.noticeDays} days` : ""],
              ]}
            />
          </Panel>
          <Panel title={viewer === "own" ? "Your prices" : "Prices"}>
            {viewer === "public" ? (
              <p className="text-soft">Send a request and we give you a price for the exact work, with {first}&rsquo;s dates checked.</p>
            ) : p.prices.length ? (
              <>
                <Facts
                  items={p.prices.map((x): [string, ReactNode] => [
                    x.work,
                    <span key={x.work} className="num">
                      {rupees(x.amount)}
                      {x.note && <span className="block text-[0.875rem] font-normal text-soft">{x.note}</span>}
                    </span>,
                  ])}
                />
                <p className="mt-3 text-[0.875rem] text-soft">
                  {viewer === "own" ? "Only the office sees these." : `What ${first} asks for. Brands never see this.`}
                </p>
              </>
            ) : (
              <p className="text-soft">
                {viewer === "own"
                  ? "Tell the office what you ask for each kind of work. Brands never see this."
                  : `${first} has not said what they ask for.`}
              </p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
