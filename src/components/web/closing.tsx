import { say } from "./say";
import { enquiryFields } from "@/lib/enquiry";
import { getSettings, hasPrivacy } from "@/lib/settings";
import { EnquiryForm, TwoPaths } from "./enquiry";

async function forms() {
  const s = await getSettings();
  return {
    ...(s.modules.requests ? { brand: await enquiryFields("brand") } : {}),
    ...(s.influencerLogin.canJoin ? { influencer: await enquiryFields("influencer") } : {}),
  };
}
/** The last part of the home page and the whole contact page. */
export async function Closing({ title, as: H = "h2", start }: { title: string; as?: "h1" | "h2"; start?: "brand" | "influencer" }) {
  return (
    <section className="w-close" id="enquiry">
      <div className="w-wrap">
        <H className="w-h1">{say(title)}</H>
        <TwoPaths forms={await forms()} privacy={await hasPrivacy()} start={start} />
      </div>
    </section>
  );
}
/** One form on the page made for that side. */
export async function OneForm({ kind, title, children }: { kind: "brand" | "influencer"; title: string; children: React.ReactNode }) {
  const f = (await forms())[kind],
    side = kind === "brand" ? "brand" : "creator";
  if (!f) return null;
  return (
    <section className={`w-one w-one-${side}`} id="enquiry">
      <div className="w-wrap">
        <div data-r="up">
          <h2 className={`w-h2 w-${side}`}>{say(title)}</h2>
          <p className="w-lead">{children}</p>
        </div>
        <div className="w-sheet">
          <EnquiryForm kind={kind} fields={f} privacy={await hasPrivacy()} />
        </div>
      </div>
    </section>
  );
}
