"use client";
import { useState } from "react";

export default function CopyFlightCode({ pnr, url, airline, portal, en }: { pnr: string; url: string; airline: string; portal: string; en: boolean }) {
  const [state, setState] = useState<"" | "ok" | "failed">("");
  const t = (he: string, eng: string) => (en ? eng : he);
  const copy = async () => {
    try { await navigator.clipboard.writeText(pnr); setState("ok"); } catch { setState("failed"); }
  };
  return (
    <main dir={en ? "ltr" : "rtl"} lang={en ? "en" : "he"} className="mx-auto w-full max-w-md px-5 py-14 text-center text-ink">
      <h1 className="text-[22px] font-bold">{t("קוד ההזמנה לטיסה", "Your airline booking code")}</h1>
      <p dir="ltr" className="mt-6 select-all rounded-2xl bg-soft py-6 font-mono text-[34px] font-bold tracking-[0.15em]">{pnr}</p>
      <button type="button" onClick={copy} className="mt-4 min-h-[52px] w-full rounded-xl bg-accent text-[17px] font-bold text-white">
        {state === "ok" ? t("הקוד הועתק", "Copied") : t("העתקת הקוד", "Copy the code")}
      </button>
      <p aria-live="polite" className="mt-2 min-h-5 text-[13px] text-muted">
        {state === "failed" ? t("ההעתקה לא הצליחה. אפשר ללחוץ לחיצה ארוכה על הקוד", "Copying didn't work. Press and hold the code instead") : ""}
      </p>
      {url && (
        <a href={url} rel="noopener noreferrer" className="mt-2 flex min-h-[52px] w-full items-center justify-center rounded-xl border border-line text-[16px] font-bold">
          {en ? "Go to the airline's website" : `לאתר ${airline}`}
        </a>
      )}
      <a href={portal} className="mt-6 inline-block text-[14px] text-muted underline">{t("לכל פרטי ההזמנה", "All booking details")}</a>
    </main>
  );
}
