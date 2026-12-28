"use client";
import { useEffect, useState, type InputHTMLAttributes } from "react";
import { CalendarDays } from "lucide-react";
import { sayDate, startPolish } from "@/lib/polish";
import "./controls.css";

/** Starts our own calendar, hints and field notes. Placed once around the whole app. */
export function Polish() {
  useEffect(startPolish, []);
  return null;
}

/** A date field. It can be typed with the keyboard, or picked from our calendar. */
export function DateInput({ className = "", value, ...rest }: InputHTMLAttributes<HTMLInputElement> & { value: string }) {
  return (
    <span className={`o-date ${className}`}>
      <input {...rest} type="date" value={value} className="input" />
      <span aria-hidden className="o-date-say" data-none={value ? undefined : ""}>
        {sayDate(value) || "Choose a date"}
      </span>
      <button type="button" aria-label="Open the calendar" disabled={rest.disabled}>
        <CalendarDays size={18} strokeWidth={1.8} aria-hidden />
      </button>
    </span>
  );
}

/** Keeps the last thing on the screen for a moment after it is closed, so it can leave smoothly. */
export function useLeave<T>(now: T, ms = 200) {
  const [last, setLast] = useState(now);
  useEffect(() => {
    if (now) return setLast(now);
    const t = setTimeout(() => setLast(now), ms);
    return () => clearTimeout(t);
  }, [now, ms]);
  return [now || last, !now && !!last] as const;
}
