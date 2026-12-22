import { createFileRoute } from "@tanstack/react-router";
import { getGeneralContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import { LEGAL, STATIC_PAGES } from "@/lib/seo/content";
import { Card, H1, H2, Prose, PublicPage } from "@/components/seo/public-page";
import { waLink } from "@/lib/pilot.config";

export const Route = createFileRoute("/privacy")({
  loader: async () => {
    const [general, index] = await Promise.all([getGeneralContentFn(), getSiteIndexFn()]);
    return { general, index };
  },
  head: ({ loaderData }) =>
    loaderData
      ? publicHead(
          {
            title: "Privacy Policy",
            description:
              "What data Jos Express collects when you book a seat, why, who we share it with, how long we keep it, and your rights under the Nigeria Data Protection Act.",
            path: STATIC_PAGES.privacy,
          },
          loaderData.index,
          [
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "Privacy Policy", path: STATIC_PAGES.privacy },
            ]),
          ],
        )
      : {},
  component: PrivacyPage,
});

function PrivacyPage() {
  const { general, index } = Route.useLoaderData();
  const s = general.settings;
  const email = LEGAL.contactEmail;
  const mail = <a href={`mailto:${email}`}>{email}</a>;
  const wa = (
    <a href={waLink(s.whatsapp, "Hi Jos Express, I have a privacy question.")}>{s.phoneDisplay}</a>
  );
  return (
    <PublicPage
      index={index}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Privacy Policy", path: STATIC_PAGES.privacy },
      ]}
    >
      <Card>
        <H1>Privacy Policy</H1>
        <Prose>
          <p className="mt-2 text-xs">Effective {LEGAL.effectiveDate}</p>
          <p>
            This policy explains how Jos Express handles your personal data when you use
            josexpress.online, book a seat, or contact us. We follow the Nigeria Data Protection Act
            2023 (NDPA) and the rules of the Nigeria Data Protection Commission (NDPC).
          </p>
          <p>
            <b>Who we are.</b> Jos Express is a product of {s.legalName}, a company registered in
            Nigeria{s.address ? `, ${s.address}` : ""}. {s.legalName} is the data controller for the
            data described here. Contact us at {mail} or on WhatsApp {wa}.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>What we collect</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <b>Booking details:</b> your name, phone number and email address; the name and phone
              number of each passenger you book for; seat numbers, travel date, route, booking
              reference, and booking status (paid, boarded, cancelled, and so on).
            </li>
            <li>
              <b>Payment details:</b> the amount, payment reference, payment method and the fee
              charged. Card and bank details are entered on Paystack&apos;s page, not ours. We never
              see or store your card number. If you pay by bank transfer, we see the name and amount
              on the transfer.
            </li>
            <li>
              <b>Account details,</b> if you create an account: your name, email, phone number and a
              password (stored by our database provider in hashed form, never readable by us).
            </li>
            <li>
              <b>Refund details:</b> if we owe you a refund and cannot return it to the original
              payment, the bank account details you send us for that refund.
            </li>
            <li>
              <b>Messages:</b> what you send us on WhatsApp, by phone, or by email, including
              feedback.
            </li>
            <li>
              <b>Technical data:</b> your device type and browser (when you install the app), the
              website or campaign that brought you to us (for example a link tag such as
              utm_source), and standard server logs (IP address, pages requested, time) kept by our
              hosting provider for security and fault-finding.
            </li>
          </ul>
          <p>
            We do not collect sensitive data such as health, religion or biometrics, and we do not
            ask for your ID number online. Bring an ID to the park so the driver can check the name
            on the booking.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Why we use it, and our legal basis</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <b>To provide your trip</b> (contract): hold and confirm your seat, take payment, send
              your ticket and trip reminders, give the driver the passenger list, check you in at
              the park, and handle cancellations and refunds.
            </li>
            <li>
              <b>To meet the law</b> (legal obligation): keep accounting and tax records, and answer
              lawful requests from regulators, the police or courts.
            </li>
            <li>
              <b>To run and improve the service</b> (legitimate interests): prevent fraud and
              misuse, keep the site secure, fix problems, see which adverts and links bring
              bookings, and ask how your trip went.
            </li>
            <li>
              <b>To send you trip ideas</b> (legitimate interests, with an easy opt-out): after a
              trip we may email you up to two short reminders to book again, about 5 and 30 days
              later. Every one has an unsubscribe link. Unsubscribing stops these for good; you
              still get emails about your bookings.
            </li>
            <li>
              <b>Safety</b> (vital interests): share what is needed with the driver, the park,
              hospitals or the authorities if there is an accident or emergency.
            </li>
          </ul>
          <p>We do not sell your data, and we do not use it for automated decisions about you.</p>
        </Prose>
      </Card>

      <Card>
        <H2>Who we share it with</H2>
        <Prose>
          <p className="mt-2">Only what each needs, for the purposes above:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b>The driver and park</b> for your departure: passenger names, phone numbers and seat
              numbers, so they can board you and reach you on the day. We send this list on WhatsApp
              the evening before.
            </li>
            <li>
              <b>Paystack</b> (Nigeria): processes online payments and refunds.
            </li>
            <li>
              <b>Supabase</b>: hosts our database and sign-in system.
            </li>
            <li>
              <b>Vercel</b>: hosts the website and app.
            </li>
            <li>
              <b>Resend</b>: sends our emails.
            </li>
            <li>
              <b>Google Analytics</b> and <b>Microsoft Clarity</b>: show us, in aggregate, how
              visitors use the public booking pages (pages opened, where people leave the booking,
              taps and scrolling) so we can improve them. Typed details and passenger names are
              hidden from them.
            </li>
            <li>
              <b>WhatsApp (Meta)</b>: when you message us, or we message you about a booking.
            </li>
            <li>
              <b>Our bank</b> (UBA), when you pay by transfer or we send a refund.
            </li>
            <li>
              <b>Authorities</b>, when the law requires it.
            </li>
          </ul>
          <p>
            Our service providers act on our instructions under contracts that require them to keep
            your data secure and confidential.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Data stored outside Nigeria</H2>
        <Prose>
          <p className="mt-2">
            Our database is hosted in the European Union (Ireland), and our website, email and
            messaging providers operate in the European Union and the United States. We only
            transfer data abroad as the NDPA allows: to providers bound by data protection contracts
            and security measures at least as protective as Nigerian law, and where needed to
            perform your booking. You can ask us for details of these safeguards.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>How long we keep it</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <b>Bookings, payments and refunds:</b> six years after the trip, because Nigerian tax
              and company law require us to keep financial records.
            </li>
            <li>
              <b>Your account:</b> until you ask us to close it. Bookings made with it are then kept
              as above.
            </li>
            <li>
              <b>Messages and feedback:</b> up to two years after the conversation ends.
            </li>
            <li>
              <b>Unsubscribe list:</b> your email, for as long as we send trip ideas, so we never
              email you again by mistake.
            </li>
            <li>
              <b>Technical and install data:</b> up to two years.
            </li>
          </ul>
          <p>After that we delete the data or make it anonymous.</p>
        </Prose>
      </Card>

      <Card>
        <H2>Storage on your device</H2>
        <Prose>
          <p className="mt-2">
            We do not use advertising cookies. The site saves a few items in your browser&apos;s
            storage so it works: your sign-in session, the booking references you made on that
            device (so you can find your tickets), and the link or campaign that brought you to us.
            On the public booking pages, Google Analytics and Microsoft Clarity set analytics
            cookies that count visits and show how the pages are used. Clearing your browser data
            removes all of these. Paystack sets its own cookies on its payment page to process and
            protect your payment.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Your rights</H2>
        <Prose>
          <p className="mt-2">Under the NDPA you can ask us to:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>tell you what data we hold about you and give you a copy;</li>
            <li>correct data that is wrong or incomplete;</li>
            <li>
              delete your data, unless the law requires us to keep it (for example, payment
              records);
            </li>
            <li>restrict or stop using your data, including for marketing;</li>
            <li>send your data to you or another organisation in a common format;</li>
            <li>withdraw any consent you gave, at any time.</li>
          </ul>
          <p>
            Email {mail} or message {wa}. We may ask you to confirm who you are, for example with
            your booking reference and the phone number on it. We reply within 30 days and do not
            charge for this.
          </p>
          <p>
            If you are unhappy with our answer, you can complain to the Nigeria Data Protection
            Commission (ndpc.gov.ng).
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Security</H2>
        <Prose>
          <p className="mt-2">
            Data is encrypted in transit (HTTPS) and at rest with our database provider. Staff
            access is limited by role and needs a personal sign-in; drivers see only their own
            passenger list. If a breach puts your data at risk, we will report it to the NDPC within
            72 hours and tell you without delay if it is likely to cause you harm.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Children</H2>
        <Prose>
          <p className="mt-2">
            You must be 18 or older to book or create an account. A parent or guardian booking for a
            child gives the child&apos;s details and is responsible for that child on the trip.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>Changes to this policy</H2>
        <Prose>
          <p className="mt-2">
            If we change how we use your data, we will update this page and its date. For important
            changes we will also email account holders and customers with upcoming trips. See also
            our <a href={STATIC_PAGES.terms}>Terms of Service</a>.
          </p>
        </Prose>
      </Card>
    </PublicPage>
  );
}
