import Link from "next/link";
import { card } from "@/components/ui";
import { aptPath } from "@/lib/apartment-url";
import { aptShortName } from "@/lib/apartment-display";
import type { OpenStay } from "@/lib/open-stays";
import type { OwnApt } from "@/lib/own-weeks-server";

/*
 * The free short stays in our own apartments, as cards: the dates, the days of the week, the
 * cheapest apartment and what it comes to per person. A card opens that apartment with the dates.
 */
const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const day = (iso: string) => DAYS[new Date(iso + "T12:00:00Z").getUTCDay()];
const dm = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}`; };
const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
export const stayHref = (s: OpenStay<OwnApt>, apt: OwnApt) => `${aptPath(apt)}?checkin=${s.checkin}&checkout=${s.checkout}`;

export default function OpenStays({ stays, others = 0 }: { stays: OpenStay<OwnApt>[]; others?: number }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
      {stays.map(s => {
        const { apt, price } = s.options[0];
        const people = Math.min(apt.max_guests || 4, 4);
        const more = s.options.slice(1, 1 + others);
        return (
          <li key={s.checkin + s.checkout} className={`${card} p-4 md:p-5 flex flex-col gap-3`}>
            <div>
              <p className="font-display font-bold text-[20px] md:text-[22px] leading-tight text-ink">יום {day(s.checkin)} עד יום {day(s.checkout)}</p>
              <p className="text-[15px] text-muted mt-1"><bdi dir="ltr">{dm(s.checkin)}–{dm(s.checkout)}</bdi> · {s.nights} לילות · {s.nights - 1} ימי סקי</p>
            </div>
            <div className="flex items-end justify-between gap-3">
              <p className="text-[15px] text-body">{aptShortName(apt)}<span className="block text-[14px] text-muted">עד {apt.max_guests} אנשים</span></p>
              <p className="text-end shrink-0">
                <span className="block font-display font-extrabold text-[24px] leading-none text-ink tabular-nums">{eur(price)}</span>
                <span className="block text-[14px] text-muted mt-1">{eur(price / people)} לאדם ב-{people}</span>
              </p>
            </div>
            <Link href={stayHref(s, apt)} className="inline-flex items-center justify-center min-h-[48px] rounded-[14px] bg-accent hover:bg-accent-hover text-white font-bold text-[16px] transition-colors">
              לדירה בתאריכים האלה
            </Link>
            {more.length > 0 && (
              <ul className="flex flex-col border-t border-line pt-1">
                {more.map(o => (
                  <li key={o.apt.id}>
                    <Link href={stayHref(s, o.apt)} className="flex items-center justify-between gap-3 min-h-[44px] text-[15px] font-bold text-accent hover:text-accent-hover">
                      <span>{aptShortName(o.apt)} <span className="font-normal text-muted">עד {o.apt.max_guests}</span></span>
                      <span className="tabular-nums">{eur(o.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
