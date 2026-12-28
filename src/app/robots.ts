import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/creator", "/partner", "/api", "/s/", "/setup", "/change-password", "/phone-code"],
    },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
