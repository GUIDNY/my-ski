import Link from "next/link";
import LegalPage, { H2, H3, UL } from "./LegalPage";

/* A faithful English translation of src/app/emergency-policy/page.tsx (December 2026). Nothing is added. */
export default function EmergencyPolicy() {
  return (
    <LegalPage lang="en" title="Emergencies, war and force majeure" updated="December 2026"
      intro={<>This is a translation of our emergency policy (<a href="/emergency-policy" hrefLang="he">original in Hebrew</a>). It adds to the regular <Link href="/en/terms">booking terms</Link> and <Link href="/en/cancellation-policy">cancellation policy</Link>, and deals with exceptional cases of war, mass flight cancellations or force majeure.</>}>
      <p>We know this is stressful. Here is exactly what happens with your money, the flight, the apartment and the ski pass if there is another exceptional situation like the one with Iran.</p>

      <H2>Important: how our service and our suppliers&apos; policies work</H2>
      <p>A significant part of the holiday is provided by external suppliers abroad, including airlines, apartment owners, equipment rental companies and ski pass suppliers. So in cases of cancellation, change or an exceptional event, we are also subject to the cancellation and refund policies of those suppliers.</p>
      <p>Following the events of last season, some suppliers have updated and tightened their cancellation terms. That is why it is important to us to show in advance, with full transparency, how we act in each case.</p>

      <H2 id="flights">Flights</H2>
      <p>If a flight is cancelled or changed in a way that entitles you to a refund from the airline, any amount the airline returns to us will be passed on to you, according to the amount actually received.</p>
      <p>Where the airline refunds the customer directly, the refund is received directly from the airline and under its policy.</p>
      <p>We will of course help as much as we can in dealing with the airline and checking the status of the refund.</p>

      <H2 id="stay">Apartments and accommodation</H2>
      <p>In most cases, once the booking has been made and confirmed with the apartment supplier, the payment is subject to the supplier&apos;s cancellation policy and is sometimes non-refundable.</p>
      <p>Where a refund cannot be obtained, we will make an effort to help reduce the loss. Among other things, we can help advertise the apartment in relevant groups and channels and try to find other guests who could use the booking.</p>
      <p>If a payment is received from transferring the booking to other guests, the relevant amount will be passed on to you, according to what was actually received.</p>

      <H2 id="pass">Ski pass</H2>
      <p>As long as the ski pass has not actually been ordered and paid for with the supplier, you will not be charged for it.</p>
      <p>Where possible, we will let you know before we buy the ski pass, so you know when the order becomes a commitment to the supplier.</p>
      <p>After the purchase, the cancellation and refund terms are those of the ski pass company.</p>

      <H2 id="during">If you are already on holiday</H2>
      <p>If an exceptional event happens during the holiday, such as flight cancellations, closed transport routes or another significant change that prevents a planned return to Israel, we will do everything we can to help find alternative solutions.</p>
      <p>This help can include finding another place to stay, checking options for alternative flights and helping you deal with the relevant suppliers.</p>
      <p>It is important to make clear that we cannot commit to paying for accommodation, flights or other extra costs caused by an event outside our control. Still, we will stay available and make a real effort to help until the best possible solution is found.</p>
      <p><b>Experience from past events:</b> in past exceptional situations too, alternative transport and flights were found within a relatively short time, and most holidaymakers were able to return to Israel within a few days. Every event is of course examined on its own circumstances, and this is not a commitment that it will be the same in the future, but in our experience there are usually several alternatives to look into.</p>

      <H2>To sum up</H2>
      <p>We cannot control the decisions of airlines, apartment owners, ski resorts or other suppliers abroad.</p>
      <p>What we can commit to is acting with full transparency, updating you with any material information, passing on to you any refund received for you, and helping as much as possible to find solutions if there is a change or an unexpected event.</p>
      <p>Our goal is that you know the exact terms of the booking in advance, and that even in an exceptional situation you have someone to deal with and get help from.</p>

      <H2 id="insurance">War cover</H2>
      <p>You can choose this when you book.</p>
      <UL>
        <li><b>Without war cover (the default, €50 saving):</b> the regular <Link href="/en/cancellation-policy">cancellation policy</Link> applies, under the law. In an emergency we pass on to you any refund we receive from the suppliers, but <b>a full refund is not guaranteed</b>.</li>
        <li><b>With war cover (recommended, +€100 per person):</b> you get the full price of the holiday back if your flight from Ben Gurion Airport is cancelled because of war or an emergency, even if the suppliers abroad do not refund us.</li>
      </UL>
      <H3>Terms of the war cover</H3>
      <ol className="list-decimal ps-6 flex flex-col gap-2">
        <li><b>What is covered:</b> cancellation of your flight from Ben Gurion Airport because of war or an emergency, for example closed airspace or flight cancellations by airlines. In that case you are refunded the full price of the holiday.</li>
        <li><b>What is not covered:</b> cancelling by choice. If you decided not to fly, for any reason, and the flight left as planned, the cover does not apply, and the regular cancellation policy does.</li>
        <li><b>The cost of the cover is not refunded:</b> the cover is an add-on, and the €100 per person paid for it is not returned. For example: a holiday costs €1,400 per person, and with the cover you paid €1,500. If the flight was cancelled, you get back €1,400 per person.</li>
        <li><b>The refund:</b> to the means of payment you used.</li>
      </ol>
      <p>Not sure what suits you? Just ask us.</p>
    </LegalPage>
  );
}
