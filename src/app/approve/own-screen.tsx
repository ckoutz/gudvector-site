"use client";

import type { ReactNode } from "react";
import { useOwnScreen } from "../display/link-screen";

// Full screen over the site's header and chat, like the counter screen; the
// site behind it is inert, so Tab can't reach it.
export function OwnScreen({ children }: { children: ReactNode }) {
  const own = useOwnScreen();
  return (
    <div ref={own} className="fixed inset-0 z-[60] overflow-y-auto bg-[#f8f5ee]">
      {children}
    </div>
  );
}
