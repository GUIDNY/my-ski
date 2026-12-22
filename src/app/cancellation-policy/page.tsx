import Link from "next/link";
import LegalShell from "@/components/LegalShell";
import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta({
  title: "מדיניות ביטול והחזרים: מה מגיע לכם לפי החוק | SkiShare",
  description: "איך מבטלים הזמנה ב-SkiShare וכמה כסף חוזר: ביטול תוך 14 ימים לפי חוק הגנת הצרכן, החזרים אחרי 14 ימים, ביטול גמיש, ביטוח מלחמה, ומה קורה במצב חירום.",
  path: "/cancellation-policy",
});

const Yes = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0F7A4F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-label="כן" role="img" className="shrink-0 mt-[5px]"><path d="M5 12l4 4 10-10" /></svg>
);
const No = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B42318" strokeWidth="2.4" strokeLinecap="round" aria-label="לא" role="img" className="shrink-0 mt-[5px]"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

function Item({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <li className="flex gap-2.5">{ok ? <Yes /> : <No />}<span>{children}</span></li>;
}

export default function CancellationPolicy() {
  return (
    <LegalShell title="מדיניות ביטול" updated="דצמבר 2026">
      <div className="flex flex-col gap-5">
        <p className="text-[17px] text-body">בקצרה: אפשר לבטל תוך 14 ימים מההזמנה ולקבל את הכסף בחזרה, פחות דמי ביטול של 5% או 100 ₪, הנמוך מביניהם. התנאי: הביטול נעשה יותר מ-7 ימים, שאינם ימי מנוחה, לפני תחילת החופשה. כך קובע חוק הגנת הצרכן, וזה חל על כל הזמנה שנעשתה באתר, בטלפון או בוואטסאפ.</p>

        <section className="rounded-card border border-line bg-white p-5 md:p-6">
          <h2 className="font-display text-[21px] md:text-[23px] font-bold text-ink mb-3">ביטול תוך 14 ימים, לפי החוק</h2>
          <ul className="flex flex-col gap-2 text-[16px] text-body">
            <Item ok>14 ימים מיום ההזמנה, או מהיום שקיבלתם את פרטי העסקה בכתב, המאוחר מביניהם</Item>
            <Item ok>דמי ביטול: 5% ממחיר העסקה או 100 ₪, הנמוך מביניהם</Item>
            <Item ok>הכסף חוזר תוך 14 ימים מהודעת הביטול, לאמצעי התשלום שבו שילמתם</Item>
            <Item ok>ביטול בגלל שלא סיפקנו את מה שהוזמן, או שהוא שונה ממה שהובטח: בלי דמי ביטול</Item>
            <Item ok>לבני 65 ומעלה, לאנשים עם מוגבלות ולעולים חדשים החוק נותן תקופה ארוכה יותר, 4 חודשים, בתנאים שקבועים בו</Item>
            <Item ok={false}>הזכות הזו לא חלה כשנשארו 7 ימים או פחות, שאינם ימי מנוחה, עד תחילת החופשה</Item>
          </ul>
        </section>

        <section className="rounded-card border border-line bg-white p-5 md:p-6">
          <h2 className="font-display text-[21px] md:text-[23px] font-bold text-ink mb-3">ביטול רגיל, אחרי 14 ימים</h2>
          <ul className="flex flex-col gap-2 text-[16px] text-body">
            <Item ok>עד 15 ימים לפני ההגעה: החזר של 50%</Item>
            <Item ok>בין 15 ל-8 ימים לפני ההגעה: החזר של 30%</Item>
            <Item ok={false}>פחות מ-8 ימים לפני ההגעה: אין החזר</Item>
            <Item ok>מצאתם מישהו שייקח את ההזמנה במקומכם? הודיעו לנו ונעביר אותה</Item>
          </ul>
        </section>

        <section className="rounded-card border border-line bg-white p-5 md:p-6">
          <h2 className="font-display text-[21px] md:text-[23px] font-bold text-ink mb-3">עוד שתי אפשרויות בזמן ההזמנה</h2>
          <ul className="flex flex-col gap-2 text-[16px] text-body">
            <Item ok><b className="text-ink">ביטול גמיש</b>, בתוספת €100 לאדם: 80% החזר עד שבוע לפני, 50% עד 24 שעות לפני ההמראה, ואחר כך אין החזר</Item>
            <Item ok><b className="text-ink">מחיר מוזל</b>, €100 הנחה לכל החבורה: מוותרים על ההחזרים של 50% ו-30%. הזכות לבטל לפי החוק, תוך 14 ימים, נשארת</Item>
          </ul>
        </section>

        <section className="rounded-card border border-line bg-white p-5 md:p-6">
          <h2 className="font-display text-[21px] md:text-[23px] font-bold text-ink mb-3">איך מבטלים?</h2>
          <p className="text-[16px] text-body">כותבים לנו בוואטסאפ או בדוא״ל, עם מספר ההזמנה או השם שעליה. זה הכול. התנאים המלאים נמצאים ב<Link href="/terms" className="text-accent font-bold">תקנון</Link>, ובכל מקרה של סתירה החוק קובע.</p>
        </section>

        <section className="rounded-card border-2 border-ok/40 bg-white p-5 md:p-6">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <h2 className="font-display text-[21px] md:text-[23px] font-bold text-ink">ביטוח מלחמה</h2>
            <span className="text-[13px] bg-ok-soft text-ok-text px-2.5 py-0.5 rounded-full font-bold"><span dir="ltr">+€100</span>/אדם</span>
          </div>
          <ul className="flex flex-col gap-2 text-[16px] text-body">
            <Item ok>הטיסה מנתב״ג בוטלה (מלחמה, סגירת שמיים, ביטולי טיסות): מקבלים בחזרה את כל מחיר החופשה</Item>
            <Item ok={false}>החלטתם לא לטוס והטיסה יצאה כרגיל: הביטוח לא מכסה, וחלה מדיניות הביטול הרגילה</Item>
            <Item ok={false}>דמי הביטוח עצמם (€100 לאדם) לא מוחזרים</Item>
            <Item ok={false}>לא ניתן לשלב עם שירות AI בלבד</Item>
          </ul>
        </section>

        <div className="rounded-card bg-warn-soft border border-warn/25 p-5 text-[15px] md:text-[16px] text-body">
          <div className="font-bold text-warn mb-1">הערה חשובה</div>
          ביטוח מלחמה כולל שירות אנושי מלא, ולא ניתן לשלב אותו עם שירות AI בלבד. לשאלות נוספות: <a href="mailto:skishareteam@gmail.com">skishareteam@gmail.com</a>
        </div>

        <Link href="/emergency-policy" className="rounded-card border border-accent/25 bg-accent-soft/60 p-5 flex flex-col gap-1 hover:border-accent/50 transition-colors">
          <span className="font-bold text-ink text-[16px] md:text-[17px]">מצב חירום, מלחמה או סגירת שמיים?</span>
          <span className="text-[15px] md:text-[16px] text-body">למצבים כאלה, כמו מה שהיה עם איראן, יש מדיניות ביטולים מורחבת: מה קורה עם הטיסות, הדירות והסקי פס. <b className="text-accent">למדיניות ←</b></span>
        </Link>
      </div>
    </LegalShell>
  );
}
