import { siteConfig } from "@/lib/site-config";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p role="note" className="rounded-lg bg-[#fff4d6] px-4 py-3 text-[15px] text-[#6b4a00]">
        Draft for review. Not yet in effect.
      </p>
      <h1 className="mt-6 font-display text-3xl font-semibold text-ink sm:text-4xl">{title}</h1>
      <div className="mt-6 space-y-6 text-[16px] leading-relaxed text-char">{children}</div>
    </div>
  );
}

export function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

export function Contact() {
  return (
    <a href={`mailto:${siteConfig.email}`} className="font-medium text-orange-ink underline underline-offset-2">
      {siteConfig.email}
    </a>
  );
}
