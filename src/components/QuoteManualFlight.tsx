"use client";
import { useState } from "react";
import ManualFlight from "@/components/ManualFlight";
import { useIsAdmin } from "@/lib/useIsAdmin";

/* Admin only, on a site quote: a small button above the profit badge that opens the flight form. */
export default function QuoteManualFlight({ quoteId, checkin, checkout, current }: { quoteId: string; checkin: string; checkout: string; current: boolean }) {
  const admin = useIsAdmin();
  const [open, setOpen] = useState(false);
  if (!admin) return null;
  return (
    <div dir="rtl" className="fixed bottom-[190px] left-4 z-[81] w-[min(360px,calc(100vw-2rem))] flex flex-col items-end">
      {open && (
        <div className="w-full max-h-[65vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
          <ManualFlight quoteId={quoteId} checkin={checkin} checkout={checkout} current={current} onChange={() => window.location.reload()} />
        </div>
      )}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="mt-2 rounded-full bg-ink px-4 py-2 text-[14px] font-bold text-white shadow-xl">
        {open ? "סגירה" : current ? "עריכת הטיסה" : "הוספת טיסה"}
      </button>
    </div>
  );
}
