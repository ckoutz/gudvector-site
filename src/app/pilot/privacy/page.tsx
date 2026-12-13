import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPilot } from "@/lib/pilot-flag";
import { siteConfig } from "@/lib/site-config";
import { Contact, LegalPage, Part } from "../legal";

export const metadata: Metadata = { title: "Oma pilot privacy", robots: { index: false, follow: false } };

export default function PilotPrivacy() {
  if (!isPilot) notFound();
  return (
    <LegalPage title="Oma pilot privacy">
      <p>This covers the Oma pilot run by {siteConfig.legalName}.</p>
      <Part title="What we keep">
        <ul className="list-disc space-y-1 pl-6">
          <li>Your family&rsquo;s name, each person&rsquo;s name and colour, and your ZIP code.</li>
          <li>What you put in Oma: events, chores, shopping, reminders, Pinboard pictures and stickers.</li>
          <li>Each person&rsquo;s Telegram account number and the messages they send Oma and get back.</li>
          <li>Whether your family has paid, from Stripe. We never see or keep card numbers.</li>
          <li>If you choose to connect Google Calendar, the events in the calendars you connect.</li>
        </ul>
      </Part>
      <Part title="How it's used">
        <p>Only to run Oma for your family. We don&rsquo;t sell it, show ads, or share it for marketing.</p>
        <p>Each family is kept apart: one family never sees another family&rsquo;s information.</p>
      </Part>
      <Part title="Who helps run it">
        <ul className="list-disc space-y-1 pl-6">
          <li>OpenAI reads the messages you send Oma to write her answers.</li>
          <li>Telegram carries the messages.</li>
          <li>Stripe takes payments on its own page.</li>
          <li>Railway stores the data, and Vercel serves the website and screen.</li>
          <li>Open-Meteo gets your ZIP code&rsquo;s location for the weather.</li>
        </ul>
      </Part>
      <Part title="Children">
        <p>
          Parents may add children&rsquo;s names and pictures for the family calendar. Oma isn&rsquo;t meant for children to
          sign up or use on their own.
        </p>
      </Part>
      <Part title="How long we keep it">
        <p>
          While your family uses Oma, and 30 days after you cancel or the pilot ends; then it&rsquo;s deleted. Ask us any
          time for a copy, or to delete it sooner.
        </p>
      </Part>
      <Part title="Questions">
        <p>
          Email <Contact />.
        </p>
      </Part>
    </LegalPage>
  );
}
