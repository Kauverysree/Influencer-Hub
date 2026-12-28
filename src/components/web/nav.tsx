"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
type L = { href: string; label: string };
/** The links of the website. The page you are on is marked. */
export function NavLinks({ links }: { links: L[] }) {
  const path = usePathname();
  return (
    <>
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            aria-current={
              (
                l.href === "/"
                  ? path === "/"
                  : path === l.href || path.startsWith(`${l.href}/`) || (l.href === "/influencers" && path === "/instagram-influencers")
              )
                ? "page"
                : undefined
            }
          >
            {l.label}
          </Link>
        </li>
      ))}
    </>
  );
}
