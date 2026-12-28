"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SendHorizontal } from "lucide-react";
import type { Result } from "@/lib/action";
import { useAct } from "./ui";

export type ChatLine = { id: number; mine: boolean; author: string; body: string; about: string; at: string; read: boolean };
/** One conversation with the office. Opening it marks the other side's messages as read. */
export function Chat({
  lines,
  send,
  seen,
  start,
  tall,
}: {
  lines: ChatLine[];
  send: (v: { body: string }) => Promise<Result<any>>;
  seen: () => Promise<Result<any>>;
  start: string;
  tall?: boolean;
}) {
  const [text, setText] = useState(""),
    [pending, act] = useAct(),
    box = useRef<HTMLDivElement>(null),
    router = useRouter();
  const fresh = lines.some((l) => !l.mine && !l.read),
    last = lines.at(-1)?.id;
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [last]);
  useEffect(() => {
    if (fresh)
      seen().then(
        () => router.refresh(),
        () => {}, // offline for a moment: they are marked the next time
      );
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => {
    if (text.trim())
      act(
        () => send({ body: text }),
        () => setText(""),
      );
  };
  return (
    <div className={`flex flex-col ${tall ? "h-[min(68dvh,40rem)]" : "h-[26rem]"}`}>
      <div ref={box} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-5" role="log" aria-label="Messages" tabIndex={0}>
        {!lines.length && <p className="py-10 text-center text-soft">{start}</p>}
        {lines.map((l) => (
          <div key={l.id} className={`flex flex-col ${l.mine ? "items-end" : "items-start"}`}>
            <p
              className={`max-w-[85%] whitespace-pre-line break-words rounded-xl px-3.5 py-2 md:max-w-[70%] ${l.mine ? "bg-brand text-on-brand" : "border border-line bg-page"}`}
            >
              {l.about && <span className="mb-0.5 block text-[0.8125rem] opacity-85">About {l.about}</span>}
              {l.body}
            </p>
            <p className="mt-1 text-[0.8125rem] text-soft">
              {l.mine ? "" : `${l.author}, `}
              {l.at}
              {l.mine && l.read ? ", read" : ""}
            </p>
          </div>
        ))}
      </div>
      <form
        className="flex items-end gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <label htmlFor="chat" className="sr-only">
          Your message
        </label>
        <textarea
          id="chat"
          rows={2}
          maxLength={2000}
          className="input !min-h-0 flex-1 resize-none"
          placeholder="Write a message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              go();
            }
          }}
        />
        <button className="btn btn-main" disabled={pending || !text.trim()}>
          <SendHorizontal size={17} aria-hidden />
          {pending ? "Sending" : "Send"}
        </button>
      </form>
    </div>
  );
}
/** Opens the page for whatever is picked. */
export function Jump({
  label,
  options,
  className = "",
}: {
  label: string;
  options: { href: string; label: string }[];
  className?: string;
}) {
  const router = useRouter();
  return (
    <select aria-label={label} className={`input ${className}`} value="" onChange={(e) => e.target.value && router.push(e.target.value)}>
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.href} value={o.href}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
