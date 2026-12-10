import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { isPilot, PILOT_COOKIE, validKey } from "@/lib/pilot";
import { Setup } from "./setup";

export const metadata: Metadata = { title: "Set up Oma", robots: { index: false, follow: false } };

export default async function SetupPage() {
  if (!isPilot) notFound();
  if (!validKey((await cookies()).get(PILOT_COOKIE)?.value)) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-ink">Open your signup link first</h1>
        <p className="mt-4 text-[17px] text-char">Use the link Cameron sent you on this phone or computer. If it was already used, ask him for a new one.</p>
      </div>
    );
  }
  return <Setup />;
}
