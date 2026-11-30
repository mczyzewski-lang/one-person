import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/*/app", "/*/admin", "/*/onboarding", "/*/login", "/*/signup"] }],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
