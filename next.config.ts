import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Database drivers load native/WASM files at runtime; keep them out of the bundle.
  serverExternalPackages: ["pg", "@electric-sql/pglite", "puppeteer-core", "@sparticuz/chromium"],
  // cacheComponents is intentionally off: marketing pages are fully static per
  // locale (generateStaticParams + setRequestLocale), see docs/ARCHITECTURE.md.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Short, shareable addresses for bio links: /en/lawyer → /en/social-media-team/lawyers
  async redirects() {
    const map: Record<string, string> = {
      "estate-agent": "real-estate", "real-estate-agent": "real-estate", freelancer: "freelancers", lawyer: "lawyers", therapist: "therapists",
      coach: "coaches", consultant: "consultants", "local-business": "local-businesses", "solo-founder": "solo-founders",
    };
    return Object.entries(map).map(([short, slug]) => ({ source: `/:locale(en|es|de|pl|fr)/${short}`, destination: `/:locale/social-media-team/${slug}`, permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Camera + microphone are needed by the Recording Studio (same origin only).
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self)" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
