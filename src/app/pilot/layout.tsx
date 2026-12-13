import Link from "next/link";

export default function PilotLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <footer className="mx-auto flex max-w-3xl gap-4 px-4 pb-10 text-[14px] text-char sm:px-6">
        <Link href="/pilot/terms" className="underline underline-offset-2">Terms</Link>
        <Link href="/pilot/privacy" className="underline underline-offset-2">Privacy</Link>
      </footer>
    </>
  );
}
