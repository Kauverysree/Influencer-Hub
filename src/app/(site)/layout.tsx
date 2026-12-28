import "@fontsource-variable/instrument-sans/wdth.css";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "lenis/dist/lenis.css";
import "./site.css";
import "./soft.css";
import "./depth.css";
import "./glow.css";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ViewTransition, type ReactNode } from "react";
import { PickProvider } from "@/components/site";
import { SiteMotion } from "@/components/web/motion";
import { NavLinks } from "@/components/web/nav";
import { getSiteNav } from "@/lib/site-nav";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { s, me, site, pages, links, account, kinds, wa } = await getSiteNav(),
    c = s.contact;
  const logo = (
    <Link href="/" className="w-logo">
      {s.brand.logo ? <img src={s.brand.logo} alt={s.brand.name} /> : s.brand.name}
    </Link>
  );
  return (
    <PickProvider>
      <div className="w-site">
        <a href="#w-page" className="w-skip">
          Skip to the content
        </a>
        <header className="w-top">
          <div className="w-top-in">
            {logo}
            <nav aria-label="Website" className="w-nav">
              <ul>
                <NavLinks links={links} />
              </ul>
            </nav>
            <div className="w-acts">
              <Link href={account.href} className="w-signin">
                {account.label}
              </Link>
              {site && (
                <Link href="/contact" className="w-btn w-btn-small">
                  Let&rsquo;s collaborate
                  <ArrowRight size={17} aria-hidden />
                </Link>
              )}
              <button type="button" className="w-knob" data-menu aria-expanded="false" aria-controls="w-menu" aria-label="Open menu">
                <i />
                <i />
              </button>
            </div>
          </div>
          <div id="w-menu" className="w-menu" inert data-open="false" data-lenis-prevent>
            <nav aria-label="Website, phone menu">
              <ul>
                <NavLinks links={links} />
                <li>
                  <Link href={account.href}>{account.label}</Link>
                </li>
                {site && (
                  <li>
                    <Link href="/contact" className="w-btn">
                      Let&rsquo;s collaborate
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        </header>
        <main id="w-page" tabIndex={-1}>
          <ViewTransition default="w-page">{children}</ViewTransition>
        </main>
        <footer className="w-foot">
          <div className="w-wrap">
            <div className="w-foot-name">
              {logo}
              {c.address && <p>{c.address}</p>}
            </div>
            <nav aria-label="Footer">
              <ul>
                {links
                  .filter((l) => l.href !== "/")
                  .map((l) => (
                    <li key={l.href}>
                      <Link href={l.href}>{l.label}</Link>
                    </li>
                  ))}
                {site && (
                  <li>
                    <Link href="/instagram-influencers">Instagram influencers</Link>
                  </li>
                )}
              </ul>
            </nav>
            <ul>
              {!me && kinds.includes("influencer") && (
                <li>
                  <Link href="/join/influencer">Sign up as an influencer</Link>
                </li>
              )}
              {!me && kinds.includes("brand") && (
                <li>
                  <Link href="/join/brand">Sign up as a brand</Link>
                </li>
              )}
              <li>
                <Link href={account.href}>{account.label}</Link>
              </li>
              {pages
                .filter((p) => p.place === "footer")
                .map((p) => (
                  <li key={p.id}>
                    <Link href={`/p/${p.slug}`}>{p.title}</Link>
                  </li>
                ))}
            </ul>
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
              {c.instagram && (
                <li>
                  <a href={c.instagram} target="_blank" rel="noopener noreferrer">
                    Instagram
                  </a>
                </li>
              )}
            </ul>
          </div>
        </footer>
      </div>
      <SiteMotion />
    </PickProvider>
  );
}
