import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPilot } from "@/lib/pilot-flag";
import { siteConfig } from "@/lib/site-config";
import { Contact, LegalPage, Part } from "../legal";

export const metadata: Metadata = { title: "Oma pilot terms", robots: { index: false, follow: false } };

export default function PilotTerms() {
  if (!isPilot) notFound();
  return (
    <LegalPage title="Oma pilot terms">
      <p>
        The Oma pilot is run by {siteConfig.legalName} (&ldquo;we&rdquo;). By signing up your family, you agree to these
        terms. You must be 18 or older to sign up a family.
      </p>
      <Part title="What Oma is">
        <p>
          A shared family calendar, chores, shopping list, reminders and a morning summary, on a counter screen and in
          Telegram. It&rsquo;s a small pilot: things may change, break or stop working, and the pilot may end.
        </p>
        <p>
          Oma isn&rsquo;t for emergencies and doesn&rsquo;t give medical, legal or money advice. Check anything important
          yourself. Oma never contacts, books or pays anyone for you.
        </p>
      </Part>
      <Part title="Your family's account">
        <p>
          Each signup link is for one family and works once. Keep the setup page and your counter screen&rsquo;s pairing to
          your household. Each person links their own Telegram, and only adds information they&rsquo;re allowed to share,
          including children&rsquo;s names and pictures.
        </p>
      </Part>
      <Part title="Telegram messages">
        <p>
          Oma messages each linked person with replies, reminders and the morning summary. Send /stop to Oma to stop
          your messages, and /start to turn them back on. Telegram&rsquo;s own terms apply to using Telegram.
        </p>
        <p>Each family has a monthly limit on messages to Oma; she tells you if you reach it.</p>
      </Part>
      <Part title="Paying, renewing and cancelling">
        <p>
          The pilot is a monthly subscription paid on Stripe&rsquo;s page, which shows the price before you pay. It renews
          automatically each month until you cancel. You can cancel any time through the Stripe link on your setup page;
          cancelling stops the next renewal, and Oma keeps working until the end of the month you paid for.
        </p>
        <p>Payments are not refunded, except where the law requires it.</p>
        <p>If a payment fails or a subscription ends, we may pause Oma for your family.</p>
      </Part>
      <Part title="Pausing or ending the pilot">
        <p>
          We may pause or end Oma for a family that misuses it, or end the pilot for everyone, with notice where we can.
          After a pilot ends or you cancel, we keep your family&rsquo;s information for 30 days so you can come back or ask
          for a copy, then delete it.
        </p>
      </Part>
      <Part title="Limits">
        <p>
          Oma is provided as it is, without warranties. To the extent the law allows, we aren&rsquo;t responsible for
          missed reminders or other indirect losses, and our total responsibility is limited to what your family paid in
          the 3 months before the claim. California law applies.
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
