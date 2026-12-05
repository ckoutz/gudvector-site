import type { Metadata } from "next";
import { Caveat } from "next/font/google";
import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE } from "@/lib/household";
import { Counter } from "./counter";
import { loadInitial } from "./initial";
import { LinkScreen, type LinkNotice } from "./link-screen";
import { DISPLAY_JS_COOKIE, displayHref, VIEWS, type View } from "./shared";

// Handwriting for the cork-board stickies (self-hosted by next/font).
const hand = Caveat({ subsets: ["latin"], variable: "--font-hand", display: "swap" });

// Add to Home Screen opens this as a full-screen "Mom Bot" app with no
// address bar. The app keeps its own cookies, apart from Safari, so it is
// paired from inside the app; the 400-day gv_display cookie survives closing
// it and restarting the iPad. The status bar takes the page's theme-color,
// which Counter and LinkScreen set to the day or night background.
export const metadata: Metadata = {
  title: "Mom Bot",
  robots: { index: false, follow: false, nocache: true },
  // Same-origin so the pairing form's POST carries this site's Origin.
  referrer: "same-origin",
  manifest: "/display/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Mom Bot", statusBarStyle: "default" },
  // Next writes only the standard tag; iOS before 17.4 reads the Apple one.
  other: { "apple-mobile-web-app-capable": "yes" },
};

// A read-only family screen. Without a valid link it shows only how to link
// it; it never shows the dashboard and never listens. Everything needed to
// see today and to pair is in the server HTML, for browsers that can't run
// the client JS (Safari before 16.4).
export default async function DisplayPage({ searchParams }: PageProps<"/display">) {
  const store = await cookies();
  const key = gvasEnv.mock ? null : (store.get(DISPLAY_COOKIE)?.value ?? null);
  const params = await searchParams;
  let notice: LinkNotice = null;
  if (gvasEnv.mock || key) {
    const asked = typeof params.view === "string" ? params.view : "day";
    const view: View = VIEWS.includes(asked as View) ? (asked as View) : "day";
    const who = typeof params.who === "string" && params.who.length <= 100 ? params.who : null;
    const initial = await loadInitial(key, view, who);
    if (initial !== "unauthorized") {
      // Without client JS, the page reloads itself and returns like the JS
      // screen does when idle: one person goes back to everyone after 2
      // minutes, another view back to Day after 5. Running JS does this
      // itself and sets the cookie.
      const refresh = initial.who
        ? `120;url=${displayHref(view, null)}`
        : view !== "day"
          ? "300;url=/display"
          : "300";
      return (
        <>
          {!store.has(DISPLAY_JS_COOKIE) && <meta httpEquiv="refresh" content={refresh} />}
          <div className={hand.variable}>
            <Counter sample={gvasEnv.mock} initial={initial} addFailed={params.note === "add_failed"} />
          </div>
        </>
      );
    }
    notice = "refused";
  }
  const { link } = params;
  if (link === "bad" || link === "offline") notice = link;
  return <LinkScreen notice={notice} />;
}
