import type { ReactNode } from "react";
/** Words between stars are set in coloured italics: "Where brands *meet influence.*" The office can do the same in Setup > Website. */
export const say = (text: ReactNode): ReactNode =>
  typeof text === "string" && text.includes("*")
    ? text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part))
    : text;
