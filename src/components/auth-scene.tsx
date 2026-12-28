import { Check, Clapperboard, Send, UserRound } from "lucide-react";

/* The picture beside the sign-in form: three framed photos and small pieces of the app floating around them.
   Decoration only, so screen readers skip it. The frames stay plain until real photos exist. */
export function AuthScene() {
  return (
    <div className="a-side max-lg:hidden">
      <div className="a-stage" aria-hidden>
        <span className="a-glow" />
        <div className="a-frame a-left">
          <span>
            <UserRound strokeWidth={1.1} />
          </span>
        </div>
        <div className="a-frame a-right">
          <span>
            <UserRound strokeWidth={1.1} />
          </span>
        </div>
        <div className="a-frame a-mid">
          <span>
            <UserRound strokeWidth={1.1} />
          </span>
          <p>
            <i />
            <i />
          </p>
        </div>
        <div className="a-note a-ask">
          <span className="a-tile">
            <Send strokeWidth={1.9} />
          </span>
          <p>
            <b>New request</b>
            <small>Evening collection</small>
          </p>
        </div>
        <div className="a-note a-yes">
          <span className="a-tile a-tile-pink">
            <Clapperboard strokeWidth={1.9} />
          </span>
          <p>
            <b>Meera said yes</b>
            <small>1 reel, 2 stories</small>
          </p>
          <span className="a-tick">
            <Check strokeWidth={3} />
          </span>
        </div>
        <div className="a-note a-paid">
          <p>
            <small>Payments on record</small>
            <b>All clear</b>
          </p>
          <span className="a-bars">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      </div>
      <p className="a-line">
        Every collaboration, <em>in one place.</em>
      </p>
    </div>
  );
}
