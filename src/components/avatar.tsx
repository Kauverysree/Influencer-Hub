import { memo } from "react";
import { BadgeCheck } from "lucide-react";

/* Muted pairs: a background and a text colour that is easy to read on it. A name always gets the same pair. */
const PAIRS = [
  ["#E7E4F7", "#40339C"],
  ["#DCEFEC", "#0C5F59"],
  ["#F6E8D8", "#7A4607"],
  ["#E3EAF6", "#28467F"],
  ["#F5E3E8", "#86304C"],
  ["#E6ECDD", "#47591F"],
];
const pairOf = (name: string) => PAIRS[[...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PAIRS.length];
const initials = (name: string) => {
  const w = name
    .replace(/\band\b/gi, " ")
    .split(/\s+/)
    .filter(Boolean);
  return ((w[0]?.[0] ?? "?") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
};
/** The one round picture of a person, the same on every screen. Without a photo it shows their initials, never a stock face. */
export const Avatar = memo(function Avatar({
  name,
  photo,
  size = 36,
  ring,
  eager,
}: {
  name: string;
  photo?: string | null;
  size?: number;
  ring?: boolean;
  eager?: boolean;
}) {
  const [bg, fg] = pairOf(name),
    box = { width: size, height: size };
  const cls = `shrink-0 rounded-full ${ring ? "ring-4 ring-white" : ""}`;
  if (photo) return <img src={photo} alt="" loading={eager ? "eager" : "lazy"} className={`${cls} bg-page object-cover`} style={box} />;
  return (
    <span
      aria-hidden
      className={`${cls} title inline-grid select-none place-items-center`}
      style={{ ...box, background: bg, color: fg, fontSize: Math.max(size * 0.37, 11) }}
    >
      {initials(name)}
    </span>
  );
});
/** A brand's logo in a square with soft corners, so brands and people are never confused. */
export const Logo = memo(function Logo({ name, logo, size = 36 }: { name: string; logo?: string | null; size?: number }) {
  const [bg, fg] = pairOf(name),
    box = { width: size, height: size, borderRadius: Math.max(size * 0.2, 6) };
  if (logo) return <img src={logo} alt="" loading="lazy" className="shrink-0 border border-line bg-white object-contain" style={box} />;
  return (
    <span
      aria-hidden
      className="title inline-grid shrink-0 select-none place-items-center"
      style={{ ...box, background: bg, color: fg, fontSize: Math.max(size * 0.37, 11) }}
    >
      {initials(name)}
    </span>
  );
});
export const Verified = ({ size = 18 }: { size?: number }) => (
  <span className="inline-flex shrink-0 text-brand" title="Checked by the office">
    <BadgeCheck size={size} aria-hidden />
    <span className="sr-only">Verified</span>
  </span>
);
/** Fills a picture area with the person's own colour until there is a real picture. */
export const plainFill = (name: string) => {
  const [bg, fg] = pairOf(name);
  return { background: `color-mix(in srgb, ${fg} 14%, ${bg})`, color: fg };
};
export function CoverBand({ name, cover, className }: { name: string; cover: string | null; className?: string }) {
  return cover ? (
    <img src={cover} alt="" className={`w-full object-cover ${className ?? "h-32 md:h-48"}`} />
  ) : (
    <div aria-hidden className={`w-full ${className ?? "h-24 md:h-28"}`} style={plainFill(name)} />
  );
}
