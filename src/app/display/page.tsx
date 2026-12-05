import type { Metadata, Viewport } from "next";
import { Caveat } from "next/font/google";
import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE } from "@/lib/household";
import { Counter } from "./counter";
import { LinkScreen } from "./link-screen";

// Handwriting for the cork-board stickies (self-hosted by next/font).
const hand = Caveat({ subsets: ["latin"], variable: "--font-hand", display: "swap" });

export const metadata: Metadata = {
  title: "Counter calendar",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#f7f3ea" };

// A read-only family screen. Without a valid link it shows only how to link
// it; it never shows the dashboard and never listens.
export default async function DisplayPage() {
  const linked = gvasEnv.mock || (await cookies()).has(DISPLAY_COOKIE);
  return linked ? (
    <div className={hand.variable}>
      <Counter sample={gvasEnv.mock} />
    </div>
  ) : (
    <LinkScreen />
  );
}
