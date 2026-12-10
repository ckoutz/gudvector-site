import { cookies } from "next/headers";
import { DEMO_COOKIE, demoOpen, isDemo } from "@/lib/demo";

/** True on the hosted demo when this browser has no working demo link. */
export async function demoShut(): Promise<boolean> {
  return isDemo && !demoOpen((await cookies()).get(DEMO_COOKIE)?.value);
}

export function DemoEnded() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-[#f6f1e7] p-8 text-center text-[#3d3a33]">
      <h1 className="text-[26px] font-bold">This Oma demo has ended.</h1>
      <p className="text-[18px]">Ask the person who sent you the link for a new one.</p>
    </div>
  );
}
