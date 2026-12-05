import type { Metadata, Viewport } from "next";
import { Caveat } from "next/font/google";
import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE } from "@/lib/household";
import { Counter } from "./counter";
import { loadInitial } from "./initial";
import { LinkScreen, type LinkNotice } from "./link-screen";
import { DISPLAY_JS_COOKIE } from "./shared";

// Handwriting for the cork-board stickies (self-hosted by next/font).
const hand = Caveat({ subsets: ["latin"], variable: "--font-hand", display: "swap" });

export const metadata: Metadata = {
  title: "Counter calendar",
  robots: { index: false, follow: false, nocache: true },
  // Same-origin so the pairing form's POST carries this site's Origin.
  referrer: "same-origin",
};

export const viewport: Viewport = { themeColor: "#f7f3ea" };

// A read-only family screen. Without a valid link it shows only how to link
// it; it never shows the dashboard and never listens. Everything needed to
// see today and to pair is in the server HTML, for browsers that can't run
// the client JS (Safari before 16.4).
export default async function DisplayPage({ searchParams }: PageProps<"/display">) {
  const store = await cookies();
  const key = gvasEnv.mock ? null : (store.get(DISPLAY_COOKIE)?.value ?? null);
  let notice: LinkNotice = null;
  if (gvasEnv.mock || key) {
    const initial = await loadInitial(key);
    if (initial !== "unauthorized") {
      return (
        <>
          {/* Reloads a screen without client JS; running JS refreshes itself and sets the cookie. */}
          {!store.has(DISPLAY_JS_COOKIE) && <meta httpEquiv="refresh" content="300" />}
          <div className={hand.variable}>
            <Counter sample={gvasEnv.mock} initial={initial} />
          </div>
        </>
      );
    }
    notice = "refused";
  }
  const { link } = await searchParams;
  if (link === "bad" || link === "offline") notice = link;
  return <LinkScreen notice={notice} />;
}
