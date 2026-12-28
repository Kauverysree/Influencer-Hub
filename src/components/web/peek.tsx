import { Check, Clapperboard, IndianRupee, Send, UserCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Shot } from "./shot";

/*
  Small pieces of the real app, drawn with example words. They show what happens after someone presses a button here.
  They are pictures, not controls, so screen readers get one sentence instead.
*/
const Yes = () => (
  <span className="s-yes">
    <Check size={14} strokeWidth={2.6} aria-hidden />
  </span>
);
const Tile = ({ children }: { children: ReactNode }) => <span className="s-tile">{children}</span>;
const Row = ({ n, name, line, end }: { n: number; name: string; line: string; end?: ReactNode }) => (
  <div className="s-row">
    <Shot n={n} ratio="1 / 1" quiet still className="s-face" />
    <p>
      <b>{name}</b>
      <span>{line}</span>
    </p>
    {end}
  </div>
);
const Peek = ({ say, children }: { say: string; children: ReactNode }) => (
  <div className="s-peek" role="img" aria-label={say}>
    <div aria-hidden>{children}</div>
  </div>
);

export const PickPeek = () => (
  <Peek say="Example: three influencers on a list, sent as one request.">
    <div className="s-card s-card-wide">
      <p className="s-card-top">
        <b>Your list</b>
        <span>3 people</span>
      </p>
      <Row n={0} name="Meera" line="Food, Coimbatore" end={<Yes />} />
      <Row n={1} name="Karthik" line="Technology, Chennai" end={<Yes />} />
      <Row n={2} name="Nila" line="Fashion, Madurai" end={<Yes />} />
    </div>
    <span className="s-press">Send one request</span>
  </Peek>
);
export const RequestPeek = () => (
  <Peek say="Example: a request for an evening collection. One influencer said yes, two were asked.">
    <div className="s-card s-card-wide">
      <p className="s-card-top">
        <b className="s-big">Evening collection</b>
      </p>
      <dl>
        <div>
          <dt>Type of work</dt>
          <dd>Reel</dd>
        </div>
        <div>
          <dt>Needed by</dt>
          <dd>10 January</dd>
        </div>
      </dl>
    </div>
    <div className="s-card s-card-in">
      <Row n={0} name="Meera" line="Said yes" end={<Yes />} />
      <Row n={1} name="Karthik" line="We asked today" />
      <Row n={2} name="Nila" line="We asked today" />
    </div>
  </Peek>
);
export const TalkPeek = () => (
  <Peek say="Example: the brand asks our office a question, and our office answers after checking with the influencer.">
    <div className="s-card s-card-wide s-talk">
      <p className="s-card-top">
        <b>Messages</b>
        <span>Always with our office</span>
      </p>
      <p className="s-say">Can the reel go up before the weekend?</p>
      <p className="s-say s-say-us">We checked with Meera. Friday evening works for her.</p>
      <p className="s-say">Perfect, fix it.</p>
    </div>
  </Peek>
);
export const PostPeek = () => (
  <Peek say="Example: a finished reel, checked by our office and waiting for the brand to approve it.">
    <div className="s-card s-post">
      <Shot kind="campaign" n={2} ratio="4 / 5" quiet still />
      <div>
        <b className="s-big">Reel from Meera</b>
        <ul>
          <li>
            <Yes />
            Sent in
          </li>
          <li>
            <Yes />
            Checked by our office
          </li>
          <li>
            <i />
            Waiting for the brand
          </li>
        </ul>
        <span className="s-press">Approve</span>
        <span className="s-press s-press-line">Ask for a change</span>
      </div>
    </div>
  </Peek>
);
export const PayPeek = () => (
  <Peek say="Example: an influencer sees which payment was received and which is still due.">
    <div className="s-card s-card-wide">
      <p className="s-card-top">
        <b>Your payments</b>
        <span>Only you and our office see this</span>
      </p>
      <div className="s-row">
        <p>
          <b>First half</b>
          <span>Received on 28 December</span>
        </p>
        <Yes />
      </div>
      <div className="s-row">
        <p>
          <b>Second half</b>
          <span>Due after the post is up</span>
        </p>
        <em>Due</em>
      </div>
    </div>
  </Peek>
);
/** The two notes that sit on the photos at the top of the home page. */
export const HeroNote = ({ who }: { who: "brand" | "influencer" }) =>
  who === "brand" ? (
    <>
      <div className="s-card s-note s-note-a" aria-hidden>
        <Tile>
          <Send size={20} />
        </Tile>
        <p>
          <b>Evening collection</b>
          <span>Request sent to our office</span>
        </p>
        <Yes />
      </div>
      <div className="s-card s-note s-note-b" aria-hidden>
        <Tile>
          <UserCheck size={20} />
        </Tile>
        <p>
          <b>3 influencers said yes</b>
          <span>We fix the dates next</span>
        </p>
      </div>
    </>
  ) : (
    <>
      <div className="s-card s-note s-note-a" aria-hidden>
        <Tile>
          <Clapperboard size={20} />
        </Tile>
        <p>
          <b>New work for you</b>
          <span>1 reel by 10 January</span>
        </p>
        <span className="s-press">Say yes</span>
      </div>
      <div className="s-card s-note s-note-b" aria-hidden>
        <Tile>
          <IndianRupee size={20} />
        </Tile>
        <p>
          <b>Payment received</b>
          <span>First half, on record</span>
        </p>
        <Yes />
      </div>
    </>
  );
