import Link from "next/link";
import OpenStays from "@/components/OpenStays";
import { bestStays } from "@/lib/open-stays";
import { loadOpenStays } from "@/lib/open-stays-server";

/** Homepage: three short stays that are free soon in our own apartments. Nothing when none is. */
export default async function ShortStays() {
  const stays = bestStays(await loadOpenStays(), 3);
  if (!stays.length) return null;
  return (
    <section aria-labelledby="short-stays" className="max-w-[1240px] mx-auto px-5 md:px-6 pt-10 md:pt-14 flex flex-col gap-5 md:gap-7">
      <div className="max-w-[820px] flex flex-col gap-2">
        <h2 id="short-stays" className="font-display text-[28px] md:text-[40px] font-bold tracking-tight leading-tight">אין לכם שבוע שלם? <span className="marker">באים ל-4 לילות</span></h2>
        <p className="text-[16px] md:text-[18px] leading-[1.7] text-[#3D4B63]">דירות שלנו שפנויות בקרוב, בימים שיש בהם טיסה ישירה לליון הלוך וחזור. המחיר לדירה כולה, כולל ניקיון.</p>
      </div>
      <OpenStays stays={stays} />
      <Link href="/short-stays" className="self-start font-bold text-[16px] md:text-[17px] text-[#1652F0] hover:text-[#0E3FC2] underline underline-offset-4">לכל התאריכים הפנויים ←</Link>
    </section>
  );
}
