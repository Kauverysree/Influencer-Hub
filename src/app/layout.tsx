import type { Metadata, Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import "./globals.css";
import { getSettings } from "@/lib/settings";
import { inkOf, readable } from "@/lib/colors";
import { ToastProvider } from "@/components/ui";
import { Polish } from "@/components/polish";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${s.brand.primary}"/><g fill="none" stroke="${readable(s.brand.primary)}" stroke-width="2.6" stroke-linecap="round"><path d="M10 21a8.5 8.5 0 0 1 0-10M22 11a8.5 8.5 0 0 1 0 10"/></g><circle cx="16" cy="16" r="3.2" fill="${readable(s.brand.primary)}"/></svg>`;
  return {
    icons: { icon: `data:image/svg+xml,${encodeURIComponent(icon)}` },
    title: { default: s.brand.name, template: `%s | ${s.brand.name}` },
    description: s.website.about,
  };
}
export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await getSettings()).brand.primary, width: "device-width", initialScale: 1 };
}
export default async function Layout({ children }: { children: ReactNode }) {
  const { brand } = await getSettings();
  const style = {
    "--brand": brand.primary,
    "--on-brand": readable(brand.primary),
    "--brand-ink": inkOf(brand.primary),
    "--accent": brand.accent,
    "--on-accent": readable(brand.accent),
  } as CSSProperties;
  return (
    <html data-scroll-behavior="smooth" lang="en" style={style}>
      <body className="font-sans">
        <ToastProvider>{children}</ToastProvider>
        <Polish />
      </body>
    </html>
  );
}
