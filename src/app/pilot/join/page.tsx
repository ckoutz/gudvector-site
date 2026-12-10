import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPilot } from "@/lib/pilot";
import { Join } from "./join";

export const metadata: Metadata = { title: "Join Oma", robots: { index: false, follow: false } };

export default function JoinPage() {
  if (!isPilot) notFound();
  return <Join />;
}
