"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { chrome, reveals } from "@/lib/site-motion";

/** Starts the movement of the website. Every page only marks its parts with data-r. */
export function SiteMotion() {
  const path = usePathname(),
    bar = useRef<ReturnType<typeof chrome> | null>(null);
  useEffect(() => {
    bar.current = chrome();
    return () => {
      bar.current?.stop();
      bar.current = null;
    };
  }, []);
  useEffect(() => {
    bar.current?.moved();
    return reveals(document.getElementById("w-page") ?? document);
  }, [path]);
  return null;
}
