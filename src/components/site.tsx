"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, Plus, X } from "lucide-react";
import type { Field, Option } from "@/lib/fields";
import { join } from "@/actions/outside";
import { brandRequest, sendRequest } from "@/actions/requests";
import { SmartForm } from "./form";

/* ---------- The visitor's own list of influencers, kept in their browser ---------- */
type Pick = { id: number; name: string };
const PickContext = createContext<{ picks: Pick[]; toggle: (p: Pick) => void; clear: () => void }>({
  picks: [],
  toggle: () => {},
  clear: () => {},
});
const usePicks = () => useContext(PickContext);
export function PickProvider({ children }: { children: ReactNode }) {
  const [picks, setPicks] = useState<Pick[]>([]);
  useEffect(() => {
    try {
      const x = JSON.parse(localStorage.getItem("hub-picks") ?? "[]");
      if (Array.isArray(x)) setPicks(x.filter((p) => Number.isInteger(p?.id) && typeof p?.name === "string").slice(0, 30));
    } catch {
      /* start empty */
    }
  }, []);
  const save = useCallback((l: Pick[]) => {
    setPicks(l);
    try {
      localStorage.setItem("hub-picks", JSON.stringify(l));
    } catch {
      /* private window */
    }
  }, []);
  return (
    <PickContext.Provider
      value={{
        picks,
        toggle: (p) => save(picks.some((x) => x.id === p.id) ? picks.filter((x) => x.id !== p.id) : [...picks, p].slice(0, 30)),
        clear: () => save([]),
      }}
    >
      {children}
    </PickContext.Provider>
  );
}
export function PickButton({ id, name, big }: Pick & { big?: boolean }) {
  const { picks, toggle } = usePicks(),
    on = picks.some((p) => p.id === id);
  return big ? (
    <button onClick={() => toggle({ id, name })} aria-pressed={on} className={`btn ${on ? "btn-line" : "btn-main"}`}>
      {on ? <Check size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
      {on ? "On your list" : "Add to your list"}
    </button>
  ) : (
    <button
      onClick={() => toggle({ id, name })}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from your list` : `Add ${name} to your list`}
      className={`grid h-9 w-9 place-items-center rounded-lg border [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${on ? "border-brand bg-brand text-on-brand" : "border-[#cdd1db] bg-white text-ink hover:border-field"}`}
    >
      {on ? <Check size={18} strokeWidth={2.4} aria-hidden /> : <Plus size={18} aria-hidden />}
    </button>
  );
}
export function PickBar({ href, portal }: { href: string; portal?: boolean }) {
  const { picks, clear } = usePicks();
  if (!picks.length) return null;
  return (
    <div
      className={`fixed inset-x-3 z-30 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl bg-accent py-2 pl-4 pr-2 text-on-accent shadow-[0_16px_40px_-12px_rgb(23_24_38/0.5)] ${portal ? "bottom-[4.4rem] md:bottom-4 xl:left-[15.75rem]" : "bottom-3"}`}
    >
      <p className="min-w-0">
        <span className="font-semibold">{picks.length} on your list</span>
        <button type="button" onClick={clear} className="ml-3 min-h-9 underline underline-offset-2">
          Clear
        </button>
      </p>
      <Link href={href} className="btn btn-main">
        Send request
      </Link>
    </div>
  );
}
const HONEY = (
  <div aria-hidden className="absolute -left-[9999px]">
    <label>
      Leave this empty
      <input id="companyWebsite" tabIndex={-1} autoComplete="off" />
    </label>
  </div>
);
const honey = () => (document.getElementById("companyWebsite") as HTMLInputElement | null)?.value ?? "";
export function RequestForm({
  preset,
  token,
  signedIn,
  privacy,
  work,
}: {
  preset: Pick[];
  token?: string;
  signedIn?: boolean;
  privacy?: boolean;
  work: Option[];
}) {
  const { picks, clear } = usePicks();
  const [removed, setRemoved] = useState<number[]>([]),
    [sent, setSent] = useState(false);
  const all = [...preset, ...picks.filter((p) => !preset.some((x) => x.id === p.id))].filter((p) => !removed.includes(p.id));
  if (sent)
    return (
      <div role="status">
        <h2 className="title text-xl">Request sent</h2>
        <p className="mt-1.5 text-soft">We look at it first, then ask the influencers, and get back to you soon.</p>
        <Link href="/influencers" className="btn btn-main mt-5">
          Keep looking
        </Link>
      </div>
    );
  const fields: Field[] = [
    ...(signedIn
      ? []
      : ([
          { name: "company", label: "Business name", type: "text", required: true },
          { name: "name", label: "Your name", type: "text", required: true },
          { name: "phone", label: "Phone or WhatsApp", type: "tel", required: true },
          { name: "email", label: "Email", type: "email" },
        ] as Field[])),
    { name: "title", label: "Campaign name", type: "text", max: 120, placeholder: "Evening collection launch" },
    { name: "workTypeId", label: "Type of work", type: "select", options: work },
    {
      name: "message",
      label: "What do you want to promote?",
      type: "textarea",
      required: true,
      placeholder: "Your product, where you sell it, and what you would like people to do",
    },
    { name: "quantity", label: "How many, for each person", type: "number", min: 1, max: 100 },
    { name: "budget", label: all.length > 1 ? "Budget for each person" : "Budget", type: "money" },
    { name: "neededBy", label: "Needed by", type: "date" },
  ];
  return (
    <div className="relative">
      <div className="mb-6">
        <h2 className="font-medium">Influencers you picked</h2>
        {all.length ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {all.map((p) => (
              <li key={p.id} className="flex items-center gap-1 rounded-lg border border-line bg-page py-0.5 pl-3 pr-0.5">
                {p.name}
                <button
                  type="button"
                  className="grid h-8 w-8 place-items-center rounded-md hover:bg-line"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => setRemoved([...removed, p.id])}
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-soft">None yet. That is fine, we can suggest people for you.</p>
        )}
        {all.length > 1 && (
          <p className="mt-2 text-[0.875rem] text-soft">Each person becomes a request of its own, so you can follow every answer.</p>
        )}
      </div>
      {HONEY}
      {!signedIn && (
        <p className="mb-6 text-soft">
          We use these details only to answer your request.
          {privacy && (
            <>
              {" "}
              Read our{" "}
              <Link href="/p/privacy" target="_blank" className="link">
                privacy page
              </Link>
              .
            </>
          )}
        </p>
      )}
      <SmartForm
        fields={fields}
        initial={{ quantity: 1 }}
        submit="Send request"
        action={async (v) => {
          const x = { ...v, influencerIds: all.map((p) => p.id), token, companyWebsite: signedIn ? "" : honey() };
          const r = await (signedIn ? brandRequest(x) : sendRequest(x));
          if (r.ok) {
            if (!signedIn) setSent(true);
            clear();
          }
          return r;
        }}
      />
    </div>
  );
}
export function JoinForm({ kind, fields, privacy }: { kind: "influencer" | "brand"; fields: Field[]; privacy: boolean }) {
  const [agree, setAgree] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div role="status">
        <h2 className="title text-xl">You are signed up</h2>
        <p className="mt-2 text-soft">
          We will look at your details and call you. After we approve you, sign in with the email and password you just chose.
        </p>
        <Link href="/" className="btn btn-main mt-6">
          Go to the home page
        </Link>
      </div>
    );
  return (
    <div className="relative">
      {HONEY}
      <SmartForm
        fields={fields}
        submit="Sign up"
        after={
          <label className="mt-7 flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              id="agree"
              className="mt-1 h-4 w-4 shrink-0"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
            />
            <span>
              I agree that you may keep and use these details to work with me
              {privacy ? (
                <>
                  , as the{" "}
                  <Link href="/p/privacy" target="_blank" className="link">
                    privacy page
                  </Link>{" "}
                  says
                </>
              ) : (
                ""
              )}
              .
            </span>
          </label>
        }
        action={async (v) => {
          const r = await join(kind, { ...v, agree, companyWebsite: honey() });
          if (r.ok) setSent(true);
          return r;
        }}
      />
    </div>
  );
}
