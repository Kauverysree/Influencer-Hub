"use client";
import { useState } from "react";
import { answerDeal, checkPost, sendPost } from "@/actions/outside";
import { answerRequest } from "@/actions/requests";
import { ActButton, Dialog, DialogButton, useAct } from "./ui";
import { SmartForm } from "./form";
/** Yes or no to a request from the office, or to work offered inside a campaign. */
export function AnswerButtons({ id, kind, title }: { id: number; kind: "request" | "work"; title: string }) {
  const [no, setNo] = useState(false),
    [why, setWhy] = useState(""),
    [pending, act] = useAct();
  const send = (yes: boolean, note = "") =>
    kind === "request" ? answerRequest(id, yes, note) : answerDeal(id, yes ? "accepted" : "declined", note);
  return (
    <div className="flex flex-wrap gap-2">
      <ActButton
        calm
        className="btn btn-main"
        title={`Accept "${title}"?`}
        confirm="You agree to the work, the date and the amount shown. The office then confirms the campaign with you."
        confirmLabel="Yes, I accept"
        action={() => send(true)}
      >
        Accept
      </ActButton>
      <button type="button" className="btn btn-line" onClick={() => setNo(true)}>
        Decline
      </button>
      <Dialog open={no} onClose={() => setNo(false)} title={`Decline "${title}"?`}>
        <label htmlFor="why" className="mb-1 block font-medium">
          Reason <span className="font-normal text-soft">(optional, only the office reads it)</span>
        </label>
        <textarea
          id="why"
          rows={3}
          className="input"
          maxLength={500}
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          placeholder="Not free on those dates"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-line" onClick={() => setNo(false)}>
            Go back
          </button>
          <button
            type="button"
            className="btn btn-bad"
            disabled={pending}
            onClick={() =>
              act(
                () => send(false, why),
                () => setNo(false),
              )
            }
          >
            Decline
          </button>
        </div>
      </Dialog>
    </div>
  );
}
export function PostButton({ id, url }: { id: number; url: string }) {
  return (
    <DialogButton
      className={`btn btn-small ${url ? "btn-line" : "btn-main"}`}
      label={url ? "Change the link" : "Add post link"}
      title="Add the link to your post"
    >
      <SmartForm
        fields={[
          {
            name: "postUrl",
            label: "Link",
            type: "url",
            required: true,
            wide: true,
            placeholder: "https://www.instagram.com/reel/...",
            hint: "The office checks it, shows it to the brand and tells you when it is approved.",
          },
        ]}
        initial={{ postUrl: url }}
        submit="Send for checking"
        action={(v) => sendPost(id, v)}
      />
    </DialogButton>
  );
}
export function CheckButtons({ id, name }: { id: number; name: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActButton className="btn btn-main btn-small" action={() => checkPost(id, true)}>
        Looks good
      </ActButton>
      <DialogButton className="btn btn-line btn-small" label="Ask for changes" title={`Changes for ${name}`}>
        <SmartForm
          fields={[
            {
              name: "feedback",
              label: "What should change?",
              type: "textarea",
              required: true,
              max: 1000,
              hint: "The office passes this on to the influencer.",
            },
          ]}
          submit="Send to the office"
          action={(v) => checkPost(id, false, v.feedback)}
        />
      </DialogButton>
    </div>
  );
}
