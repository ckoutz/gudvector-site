import type { NextConfig } from "next";

import { configuredBrandId, proxyHosts } from "./src/lib/brand-ids";
import { isDemo } from "./src/lib/demo";
import { isPilot } from "./src/lib/pilot-flag";

// A client deployment (a known NEXT_PUBLIC_BRAND, see src/lib/brand.ts) serves only
// the portal, owner dashboard and quote pages; Güd Vector's own pages go to sign-in.
const gudVectorPages = ["/", "/websites", "/office", "/custom-ai", "/contact", "/privacy", "/terms", "/sms-opt-in", "/landscaping", "/landscapers", "/owner-approved-quoting", "/dont-want-to-learn-software", "/who-we-help", "/concord", "/house-cleaning", "/handyman", "/plumbing", "/painting", "/heating-and-cooling", "/hvac"];
const isClientBrand = configuredBrandId() !== "gudvector";
// Forms (server actions) posted from a proxying site arrive with that site's Origin.
const allowedOrigins = [...proxyHosts[configuredBrandId()]];

const nextConfig: NextConfig = {
  // The counter screen compares these with /display/version to reload itself onto a new deploy.
  env: {
    DISPLAY_BUILD: (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7),
    DISPLAY_BUILT_AT: new Date().toISOString(),
    // The hosted demo's made-up names reach the screen's own code too.
    OMA_DEMO: isDemo ? "1" : "",
    // The friends' pilot: the family's own screen shows the tour once.
    OMA_PILOT: isPilot ? "1" : "",
  },
  // The hosted demo is only the counter screen; every other page is the screen.
  ...(isDemo || isPilot
    ? {
        async headers() {
          return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Referrer-Policy", value: "no-referrer" }] }];
        },
      }
    : {}),
  ...(allowedOrigins.length ? { experimental: { serverActions: { allowedOrigins } } } : {}),
  async redirects() {
    if (isPilot) {
      // Only the family's screen, setup and the legal pages; Güd Vector's pages aren't here.
      return [
        { source: "/", destination: "/pilot/setup", permanent: false },
        { source: "/:path((?!display(?:/|$)|pilot(?:/|$)|terms$|privacy$)(?!.*\\.[a-z0-9]+$).*)", destination: "/pilot/setup", permanent: false },
      ];
    }
    if (isDemo) {
      return [
        { source: "/", destination: "/display", permanent: false },
        // Pages only: files (icons, the phone frame, robots.txt) are served as they are.
        { source: "/:path((?!display(?:/|$)|demo/)(?!.*\\.[a-z0-9]+$).*)", destination: "/display", permanent: false },
      ];
    }
    return [
      ...(isClientBrand
        ? gudVectorPages.map((source) => ({ source, destination: "/portal/login", permanent: false }))
        : []),
      { source: "/book", destination: "/contact", permanent: true },
      { source: "/bay-area", destination: "/", permanent: true },
      { source: "/concord", destination: "/who-we-help", statusCode: 301 },
      { source: "/landscapers", destination: "/landscaping", statusCode: 301 },
      { source: "/hvac", destination: "/heating-and-cooling", statusCode: 301 },
      { source: "/service-businesses", destination: "/", permanent: true },
      { source: "/jobber-housecall-site-builder", destination: "/websites", permanent: true },
      { source: "/compare", destination: "/websites", permanent: true },
      { source: "/website-booking", destination: "/office", permanent: true },
    ];
  },
};

export default nextConfig;
