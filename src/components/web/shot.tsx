import { ViewTransition, type CSSProperties } from "react";
import { Image as ImageIcon, Package, UserRound, UsersRound } from "lucide-react";

/*
  Every picture on the website goes through here. A real photo is shown as it is. Until there is one, a plain coloured
  block takes its place, in the same size, with a label that says which photo belongs there. No invented faces.
*/
const ICONS = { person: UserRound, product: Package, campaign: ImageIcon, team: UsersRound, life: ImageIcon } as const;
const WORDS = {
  person: "Influencer photo",
  product: "Product photo",
  campaign: "Campaign photo",
  team: "Team photo",
  life: "Lifestyle photo",
} as const;
export type ShotKind = keyof typeof WORDS;
export function Shot({
  src,
  kind = "person",
  n = 0,
  ratio = "4 / 5",
  alt = "",
  eager,
  className = "",
  still,
  quiet,
  name,
  label,
}: {
  src?: string | null;
  kind?: ShotKind;
  /** which of the three block colours */ n?: number;
  ratio?: string;
  alt?: string;
  eager?: boolean;
  className?: string;
  /** no reveal, for the first screen */ still?: boolean;
  /** no label, where the same photo is labelled next to it */ quiet?: boolean;
  /** pictures with the same name glide into each other between pages */ name?: string;
  label?: string;
}) {
  const Icon = ICONS[kind];
  const box = (
    <span className={`w-shot w-tone-${n % 3} ${className}`} style={{ "--ratio": ratio } as CSSProperties}>
      <span className="w-shot-in" data-r={still ? undefined : "photo"}>
        <span className="w-shot-move">
          <Icon className="w-shot-icon" strokeWidth={1.25} aria-hidden />
          {src && (
            <img
              src={src}
              alt={alt}
              data-real=""
              loading={eager ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={eager ? "high" : undefined}
            />
          )}
        </span>
        {!src && !quiet && (
          <span className="w-shot-note">
            {label ?? WORDS[kind]}
            <span> goes here</span>
          </span>
        )}
      </span>
    </span>
  );
  return name ? (
    <ViewTransition name={name} share="w-glide" default="none">
      {box}
    </ViewTransition>
  ) : (
    box
  );
}
export const Sample = () => <span className="w-sample">Sample</span>;
/** Said once in every section that still shows made-up entries. */
export const SampleNote = ({ show, children }: { show: boolean; children: React.ReactNode }) =>
  show ? <p className="w-note">{children}</p> : null;
