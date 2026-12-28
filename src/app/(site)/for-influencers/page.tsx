import Link from "next/link";
import { joinKinds } from "@/lib/settings";
import { needWebsite } from "@/lib/site-nav";
import { OneForm } from "@/components/web/closing";
import { Cta, Head, InstaMark } from "@/components/web/parts";
import { Shot } from "@/components/web/shot";
export const metadata = {
  title: "For influencers",
  description: "Join our influencer network. We bring you brand partnerships and look after the campaign with you.",
};
const GET = [
  ["Join our influencer network", "Send us your profile. We look at each one ourselves and call you."],
  ["Get discovered by brands", "Your profile is on our website, where brands look for people like you."],
  ["Access collaboration opportunities", "We bring you requests that fit what you make. You say yes or no."],
  ["Build long-term brand relationships", "When a campaign goes well, we work on the next one with the same brand."],
  ["Get support with campaign coordination", "Briefs, dates and changes come through us, so you can get on with creating."],
  ["Showcase your content and portfolio", "Your best posts stay on your page, next to the brands you made them for."],
];
export default async function Page() {
  const s = await needWebsite(),
    login = joinKinds(s).includes("influencer");
  return (
    <>
      <section className="w-chero">
        <div className="w-wrap">
          <div>
            <h1 className="w-h1 w-creator">
              Your influence deserves <em>the right partnerships.</em>
            </h1>
            <p className="w-lead">
              You make the work. We find the brands that suit it, agree the terms with them and stay with you until the campaign is done.
            </p>
            <Cta href={s.influencerLogin.canJoin ? "#enquiry" : "/contact"} side="creator">
              Join our influencer network
            </Cta>
          </div>
          <div className="w-chero-photos">
            <Shot src={s.website.picCreators} n={1} eager still />
            <Shot n={4} ratio="3 / 4" eager still />
          </div>
        </div>
      </section>
      <section className="w-wrap w-part">
        <Head title="What you get *from us*" side="creator" />
        <dl className="w-gets">
          {GET.map(([a, b]) => (
            <div key={a} data-r="up">
              <dt className="w-creator">{a}</dt>
              <dd>{b}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="w-sand w-part">
        <div className="w-wrap w-page-show">
          <div data-r="up">
            <h2 className="w-h2 w-creator">
              A page <em>of your own</em>
            </h2>
            <p className="w-lead">
              Brands see your photo, your numbers and your best work in one place. Your phone number and your prices are never on it.
            </p>
            {login && (
              <p>
                Already working with us?{" "}
                <Link href="/login" className="w-more">
                  Sign in
                </Link>
              </p>
            )}
          </div>
          <div className="w-mock" aria-hidden>
            <Shot n={1} quiet />
            <div>
              <p className="w-creator">Your name</p>
              <p className="w-handle">
                <InstaMark />
                @yourname
              </p>
              <p>What you make, and where you are</p>
              <dl>
                <div>
                  <dt>Followers</dt>
                  <dd>Your count</dd>
                </div>
                <div>
                  <dt>Engagement</dt>
                  <dd>Your rate</dd>
                </div>
              </dl>
              <span className="w-btn w-btn-creator w-btn-small">Collaborate</span>
            </div>
          </div>
        </div>
      </section>
      <OneForm kind="influencer" title="Let's find your next *brand partnership.*">
        It takes two minutes.{" "}
        {login && (
          <>
            Want your own login straight away?{" "}
            <Link href="/join/influencer" className="w-more">
              Create an account
            </Link>
          </>
        )}
      </OneForm>
    </>
  );
}
