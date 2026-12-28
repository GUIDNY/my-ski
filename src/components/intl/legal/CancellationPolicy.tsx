import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/intl/config";
import LegalPage, { H2, UL } from "./LegalPage";

/* A faithful English translation of src/app/cancellation-policy/page.tsx (December 2026). Nothing is added. */
export default function CancellationPolicy() {
  return (
    <LegalPage lang="en" title="Cancellation policy" updated="December 2026"
      intro={<>This is a translation of our cancellation policy (<a href="/cancellation-policy" hrefLang="he">original in Hebrew</a>).</>}>
      <p>In short: you can cancel within 14 days of booking and get your money back, less a cancellation fee of 5% or ILS 100, whichever is lower. The condition: you cancel more than 7 days, not counting rest days, before the holiday begins. This is set by the Israeli Consumer Protection Law, and it applies to every booking made on the website, by phone or on WhatsApp.</p>

      <H2>Cancelling within 14 days, under the law</H2>
      <UL>
        <li>14 days from the day you booked, or from the day you received the details of the transaction in writing, whichever is later.</li>
        <li>Cancellation fee: 5% of the transaction price or ILS 100, whichever is lower.</li>
        <li>The money is returned within 14 days of the notice of cancellation, to the means of payment you used.</li>
        <li>Cancelling because we did not provide what was booked, or because it is different from what was promised: no cancellation fee.</li>
        <li>For people aged 65 and over, people with disabilities and new immigrants to Israel, the law gives a longer period, 4 months, under the conditions it sets.</li>
        <li><b>This right does not apply</b> when 7 days or fewer, not counting rest days, are left before the holiday begins.</li>
      </UL>

      <H2>Regular cancellation, after 14 days</H2>
      <UL>
        <li>Up to 15 days before arrival: a 50% refund.</li>
        <li>Between 15 and 8 days before arrival: a 30% refund.</li>
        <li>Less than 8 days before arrival: no refund.</li>
        <li>Found someone to take the booking in your place? Let us know and we will transfer it.</li>
      </UL>

      <H2>Two more options when you book</H2>
      <UL>
        <li><b>Flexible cancellation</b>, for an extra €100 per person: an 80% refund up to a week before, 50% up to 24 hours before take-off, and no refund after that.</li>
        <li><b>Discounted price</b>, €100 off for the whole group: you give up the 50% and 30% refunds. The right to cancel under the law, within 14 days, remains.</li>
      </UL>

      <H2>How do I cancel?</H2>
      <p>Write to us on WhatsApp or by email, with the booking number or the name on the booking. That is all. The full conditions are in the <Link href="/en/terms">booking terms</Link>, and if there is any contradiction, the law decides.</p>

      <H2>War cover (+€100 per person)</H2>
      <UL>
        <li>Your flight from Ben Gurion Airport was cancelled (war, closed airspace, flight cancellations): you get the full price of the holiday back.</li>
        <li>You decided not to fly and the flight left as planned: the cover does not apply, and the regular cancellation policy does.</li>
        <li>The cost of the cover itself (€100 per person) is not refunded.</li>
        <li>War cover includes full human service, and cannot be combined with the AI-only service.</li>
      </UL>
      <p>More questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>

      <H2>Emergency, war or closed airspace?</H2>
      <p>For situations like these, as happened with Iran, there is an extended cancellation policy: what happens with the flights, the apartments and the ski passes. <Link href="/en/emergency-policy">Read the emergency policy</Link></p>
    </LegalPage>
  );
}
