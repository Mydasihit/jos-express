import { createFileRoute } from "@tanstack/react-router";
import { getGeneralContentFn, getSiteIndexFn } from "@/lib/seo-content.functions";
import { publicHead } from "@/lib/seo/head";
import { breadcrumbLd } from "@/lib/seo/schema";
import { LEGAL, STATIC_PAGES } from "@/lib/seo/content";
import { Card, H1, H2, Prose, PublicPage } from "@/components/seo/public-page";
import { PILOT, waLink } from "@/lib/pilot.config";

export const Route = createFileRoute("/terms")({
  loader: async () => {
    const [general, index] = await Promise.all([getGeneralContentFn(), getSiteIndexFn()]);
    return { general, index };
  },
  head: ({ loaderData }) =>
    loaderData
      ? publicHead(
          {
            title: "Terms of Service",
            description:
              "The terms for booking a Jos Express seat between Jos and Abuja: payment, seat holds, departure, cancellation and refunds, luggage, and your rights.",
            path: STATIC_PAGES.terms,
          },
          loaderData.index,
          [
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "Terms of Service", path: STATIC_PAGES.terms },
            ]),
          ],
        )
      : {},
  component: TermsPage,
});

function TermsPage() {
  const { general, index } = Route.useLoaderData();
  const s = general.settings;
  const email = LEGAL.contactEmail;
  const mail = <a href={`mailto:${email}`}>{email}</a>;
  const wa = (
    <a href={waLink(s.whatsapp, "Hi Jos Express, I have a question about my booking.")}>
      {s.phoneDisplay}
    </a>
  );
  return (
    <PublicPage
      index={index}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Terms of Service", path: STATIC_PAGES.terms },
      ]}
    >
      <Card>
        <H1>Terms of Service</H1>
        <Prose>
          <p className="mt-2 text-xs">Effective {LEGAL.effectiveDate}</p>
          <p>
            These terms apply when you use josexpress.online or book a seat with Jos Express. Jos
            Express is a product of {s.legalName}, a company registered in Nigeria
            {s.address ? `, ${s.address}` : ""} (&quot;we&quot;, &quot;us&quot;). By booking, you
            agree to these terms for yourself and the passengers you book for. Please also read our{" "}
            <a href={STATIC_PAGES.privacy}>Privacy Policy</a>.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>1. What we do</H2>
        <Prose>
          <p className="mt-2">
            We sell seats in 5-seater cars between Jos and Abuja: 4 passengers per car, one in front
            and three at the back. The car and driver come from licensed drivers at the motor park
            shown on your ticket. We arrange the trip, take your payment, give you a confirmed seat,
            and are responsible to you for the promises in these terms: your seat, the departure,
            and your refund when one is due. The driver is responsible for driving safely and
            lawfully.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>2. Booking and payment</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              The fare is the price per seat shown when you book, in naira, including our booking
              fee. There are no extra charges at the park.
            </li>
            <li>
              Pay online through Paystack (card, bank transfer or USSD), or by bank transfer to the
              account shown at checkout.
            </li>
            <li>
              An unpaid booking holds your seat for {PILOT.holdMinutes} minutes. If we have not
              received payment by then, the seat is released and the booking is cancelled.
            </li>
            <li>
              Your seat is confirmed when payment is received. We send your booking reference by
              email and show it on your ticket page.
            </li>
            <li>
              Booking for a departure closes at 8pm the night before, or earlier if the car is full.
            </li>
            <li>
              Give correct names and phone numbers. The driver checks the passenger name against the
              booking, so each passenger should bring an ID.
            </li>
            <li>You must be 18 or older to book. An adult must travel with any child under 18.</li>
          </ul>
        </Prose>
      </Card>

      <Card>
        <H2>3. On the day</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              Be at the park at least 15 minutes before the departure time on your ticket, and show
              your booking reference.
            </li>
            <li>
              Most departures are <b>guaranteed</b>: the car leaves at the time on your ticket, full
              or not, and may leave up to {PILOT.departureWindowMinutes} minutes late. If a
              departure is marked &quot;leaves when full&quot; at booking, you board first and the
              car leaves once it is full.
            </li>
            <li>
              Journey times are estimates. Traffic, weather, roadworks, checkpoints and security
              conditions can cause delays we do not control.
            </li>
            <li>
              Abuja trips end at the drop-off point shown at booking ({PILOT.abujaDropoff}). Other
              stops are at the driver&apos;s discretion and only where safe.
            </li>
          </ul>
        </Prose>
      </Card>

      <Card>
        <H2>4. If you cancel or miss the car</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <b>Free cancellation until 8pm the night before</b> departure. Cancel on your ticket
              page with your booking reference and the last 4 digits of your phone number, or
              message us on WhatsApp. You get a full refund of what you paid.
            </li>
            <li>
              <b>After 8pm the night before</b>, or if you miss the car, the fare is not refundable,
              because we have committed the seat to the driver.
            </li>
          </ul>
        </Prose>
      </Card>

      <Card>
        <H2>5. If we cancel or something goes wrong on our side</H2>
        <Prose>
          <p className="mt-2">
            If we cancel your departure, change it so that you can no longer travel, or fail to
            provide your seat, you choose either a full refund or a seat on another departure at no
            extra cost. We will tell you as soon as we know, by phone, WhatsApp or email.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>6. Refunds</H2>
        <Prose>
          <p className="mt-2">
            We send refunds within 5 working days of the cancellation, for the full amount you paid.
            Refunds go back through Paystack to the original payment, or by bank transfer to an
            account in your name that you give us. Your bank may take a few extra days to show the
            money. Refunds are only paid to the person who paid for the booking.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>7. Luggage</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              Bring what fits safely in the boot with other passengers&apos; bags. If you are
              carrying something large or heavy, tell us on WhatsApp before you travel.
            </li>
            <li>
              The driver may refuse items that do not fit safely or would block other passengers.
            </li>
            <li>
              Do not carry anything illegal, dangerous, flammable or explosive, live animals, or
              items that smell strongly or leak.
            </li>
            <li>
              Keep money, phones, documents and valuables with you. Tell us at once if a bag is lost
              or damaged, and we will work with the driver and park to resolve it.
            </li>
          </ul>
        </Prose>
      </Card>

      <Card>
        <H2>8. Behaviour and safety</H2>
        <Prose>
          <p className="mt-2">
            Wear your seatbelt, and do not smoke, drink alcohol or use drugs in the car. Treat the
            driver and other passengers with respect. The driver may refuse to carry, or ask to
            leave at a safe place, anyone who is drunk, violent, abusive or endangering others; no
            refund is due in that case. Tell us straight away if the driver drives dangerously or
            behaves badly, and we will act on it.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>9. Accounts</H2>
        <Prose>
          <p className="mt-2">
            You do not need an account to book. If you create one, keep your password private and
            tell us if you think someone else has used it. We may suspend accounts used for fraud or
            misuse of the service.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>10. Our responsibility to you</H2>
        <Prose>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              Nothing in these terms limits your rights under the Federal Competition and Consumer
              Protection Act 2018 or any other law that protects consumers, or our responsibility
              for death or injury caused by negligence, fraud, or anything else the law does not
              allow us to limit.
            </li>
            <li>
              Otherwise, our liability for a booking is limited to the amount you paid for it.
            </li>
            <li>
              We are not responsible for losses caused by events outside our reasonable control,
              such as road closures, severe weather, strikes, security incidents or orders of the
              authorities. If such an event stops your trip, we will offer a refund or another
              departure.
            </li>
          </ul>
        </Prose>
      </Card>

      <Card>
        <H2>11. Complaints</H2>
        <Prose>
          <p className="mt-2">
            Message us on WhatsApp {wa} or email {mail} with your booking reference. We aim to reply
            within 2 working days and to resolve complaints within 14 days. If you are not
            satisfied, you can contact the Federal Competition and Consumer Protection Commission
            (fccpc.gov.ng).
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>12. Law and disputes</H2>
        <Prose>
          <p className="mt-2">
            These terms are governed by the laws of the Federal Republic of Nigeria. We will try to
            settle any dispute with you first by talking. If that fails, the courts of Plateau State
            have jurisdiction, without taking away your right to bring a claim where the law allows.
          </p>
        </Prose>
      </Card>

      <Card>
        <H2>13. Changes to these terms</H2>
        <Prose>
          <p className="mt-2">
            We may update these terms. The version on this page when you book applies to that
            booking. Changes do not affect bookings already made.
          </p>
        </Prose>
      </Card>
    </PublicPage>
  );
}
