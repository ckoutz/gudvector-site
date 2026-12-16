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
          <li>What you put in Oma: events, chores, shopping, reminders, Pinboard pictures and stickers. Pictures are kept with their camera, place and date details removed.</li>
          <li>Whose turn each chore is, what was done or skipped, and dinner votes. These decide what Oma suggests next; Oma doesn&rsquo;t learn habits, and nothing is used to train an AI.</li>
          <li>Each person&rsquo;s Telegram account number, every message they send Oma, and her replies.</li>
          <li>Whether your family has paid, from Stripe. We never see or keep card numbers.</li>
          <li>Your events are kept in Oma&rsquo;s own calendar. The pilot doesn&rsquo;t connect to Google Calendar.</li>
        </ul>
      </Part>
      <Part title="How it's used">
        <p>Only to run Oma for your family. We don&rsquo;t sell it, show ads, or share it for marketing.</p>
        <p>Each family is kept apart: one family never sees another family&rsquo;s information.</p>
      </Part>
      <Part title="Who helps run it">
        <ul className="list-disc space-y-1 pl-6">
          <li>
            OpenAI writes Oma&rsquo;s answers. For each message it gets the message, the conversation&rsquo;s recent messages,
            and the family information Oma looks up to answer (events, chores, lists and reminders), plus any picture you
            send so she can read it. OpenAI&rsquo;s API terms say it may keep this for up to 30 days to check for abuse, and
            doesn&rsquo;t use it to train its models.
          </li>
          <li>Telegram carries the messages.</li>
          <li>Stripe takes payments on its own page.</li>
          <li>Railway runs Oma and stores the data, and Vercel serves the website and screen.</li>
          <li>Cloudflare (R2) stores the pictures and the daily backups.</li>
          <li>Resend sends {siteConfig.legalName} email notices about your family&rsquo;s use of Oma, which may include your family&rsquo;s name.</li>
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
          While your family uses Oma. Messages, Oma&rsquo;s replies and your YES confirmations are deleted after 90 days.
          Deleted events, chores and list items are gone right away. A removed picture or sticker can be put back
          for 30 days, then it&rsquo;s deleted, and a picture that was never used is deleted after 7 days.
        </p>
        <p>
          A full backup is made every day and each one is kept for 30 days, so anything deleted stays in the backups for up
          to 30 more days, then it&rsquo;s gone.
        </p>
        <p>
          Ask us any time, including when you cancel or the pilot ends, and we delete your family&rsquo;s information in
          one step: people, events, chores, lists, reminders, pictures, stickers, messages and settings. If you pay
          monthly, cancel in Stripe first so you aren&rsquo;t charged again; Stripe keeps its own payment records. Ask us
          any time for a copy.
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
