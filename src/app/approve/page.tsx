import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { APPROVE_COOKIE, fetchApprovals, sampleApprovals } from "@/lib/approve";
import { gvasEnv } from "@/lib/gvas";
import { Approver } from "./approver";

// Added to the Home Screen as "Oma Approve": a member's own phone approving
// their private requests (Okta-style number match). The installed app keeps
// its own cookies, so it is paired from inside the app.
export const metadata: Metadata = {
  title: "Oma Approve",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
  manifest: "/approve/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Oma Approve", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = { themeColor: "#f8f5ee", width: "device-width", initialScale: 1 };

const NOTES: Record<string, string> = {
  bad_code: "That code didn't work. Text Oma \"set up approvals\" for a new one.",
  unavailable: "Can't reach Oma right now. Try again in a minute.",
};

export default async function ApprovePage({ searchParams }: PageProps<"/approve">) {
  const params = await searchParams;
  const note = typeof params.note === "string" ? NOTES[params.note] : undefined;
  const key = gvasEnv.mock ? null : ((await cookies()).get(APPROVE_COOKIE)?.value ?? null);
  const initial = gvasEnv.mock ? sampleApprovals() : key ? await fetchApprovals(key) : "unauthorized";
  if (initial === "unauthorized") {
    return (
      // Full screen over the site's header and chat, like the counter screen.
      <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#f8f5ee]">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 bg-[#f8f5ee] px-6 py-12 text-stone-800">
        <h1 className="text-2xl font-semibold">Oma Approve</h1>
        <p>
          This phone answers Oma when she needs your OK for something private. Text Oma &ldquo;set up approvals&rdquo;
          and she texts you a code.
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-stone-700">
          <li>In Safari, tap Share, then Add to Home Screen.</li>
          <li>Open Oma Approve from the Home Screen.</li>
          <li>Type the code here.</li>
        </ol>
        <form method="post" action="/approve/session" className="flex flex-col gap-3">
          <label htmlFor="code" className="text-sm font-medium">
            Code from Oma
          </label>
          <input
            id="code"
            name="code"
            required
            autoComplete="one-time-code"
            autoCapitalize="characters"
            placeholder="K7QM-3XPD"
            maxLength={12}
            className="rounded-lg border border-stone-300 bg-white px-4 py-3 text-xl tracking-widest uppercase"
          />
          <button className="rounded-lg bg-stone-800 px-4 py-3 text-lg font-medium text-white">Pair this phone</button>
        </form>
        {note && <p className="text-red-700">{note}</p>}
      </main>
      </div>
    );
  }
  return <Approver initial={initial === "unavailable" ? null : initial} sample={gvasEnv.mock} />;
}
