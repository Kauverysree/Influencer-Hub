"use client";
import { say } from "./say";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Field } from "@/lib/fields";
import { sendEnquiry } from "@/actions/outside";
import { SmartForm } from "@/components/form";

type Kind = "brand" | "influencer";
const SAY = {
  brand: {
    title: "Let's build *your next campaign.*",
    line: "Tell us what you want to promote. We come back with creators who suit it.",
    open: "I'm a brand",
    send: "Send brand enquiry",
  },
  influencer: {
    title: "Let's find your next *brand partnership.*",
    line: "Tell us who you are and what you make. We look at every profile ourselves.",
    open: "I'm an influencer",
    send: "Send influencer enquiry",
  },
} as const;
export function EnquiryForm({ kind, fields, privacy }: { kind: Kind; fields: Field[]; privacy: boolean }) {
  const [agree, setAgree] = useState(false),
    [sent, setSent] = useState(false);
  if (sent)
    return (
      <div role="status" className="w-sent">
        <h3 className="w-h3">Thank you. We have your details.</h3>
        <p>
          {kind === "brand"
            ? "Our team reads every enquiry and calls you back to plan the next step."
            : "Our team looks at your profile and calls you when we can take it further."}
        </p>
      </div>
    );
  return (
    <div className="relative">
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Leave this empty
          <input id="companyWebsite" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <SmartForm
        key={kind}
        fields={fields}
        submit={SAY[kind].send}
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
              I agree that you may keep and use these details to answer me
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
          const r = await sendEnquiry(kind, {
            ...v,
            agree,
            companyWebsite: (document.getElementById("companyWebsite") as HTMLInputElement | null)?.value ?? "",
          });
          if (r.ok) setSent(true);
          return r;
        }}
      />
    </div>
  );
}
/** Two ways in. Choosing a side opens its form right below. */
export function TwoPaths({ forms, privacy, start }: { forms: Partial<Record<Kind, Field[]>>; privacy: boolean; start?: Kind }) {
  const kinds = (["brand", "influencer"] as const).filter((k) => forms[k]),
    [now, setNow] = useState<Kind | undefined>(start && forms[start] ? start : undefined);
  useEffect(() => {
    const h = location.hash.slice(1);
    if (h === "brand" || h === "influencer") setNow(h);
  }, []);
  if (!kinds.length) return null;
  const at = now ?? kinds[0];
  return (
    <div className="w-paths">
      <div className="w-paths-pick" role="group" aria-label="Who are you?">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={at === k}
            aria-controls="w-enquiry"
            data-path={k}
            className={`w-path w-path-${k}`}
            onClick={() => setNow(k)}
          >
            <span className="w-path-who">{SAY[k].open}</span>
            <span className={`w-h3 ${k === "brand" ? "w-brand" : "w-creator"}`}>{say(SAY[k].title)}</span>
            <span>{SAY[k].line}</span>
          </button>
        ))}
      </div>
      <div id="w-enquiry" className="w-sheet">
        <EnquiryForm key={at} kind={at} fields={forms[at]!} privacy={privacy} />
      </div>
    </div>
  );
}
