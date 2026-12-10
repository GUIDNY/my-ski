"use client";

import type { ReactNode } from "react";

/*
 * One line of the order's follow-up card: a label, a one-line summary and, when
 * there is more to see, a toggle that opens the details under it. Amber only
 * when something needs handling; everything else stays quiet grey.
 */
export default function TrackLine({ label, summary, warn, ok, open, onToggle, children }: {
  label: string; summary: ReactNode; warn?: boolean; ok?: boolean;
  open?: boolean; onToggle?: () => void; children?: ReactNode;
}) {
  const can = !!onToggle && !!children;
  return (
    <div className="px-3.5 py-2.5">
      <button type="button" onClick={can ? onToggle : undefined} disabled={!can} aria-expanded={can ? !!open : undefined}
        className={`flex w-full items-baseline gap-3 text-right text-[13px] ${can ? "cursor-pointer" : "cursor-default"}`}>
        <span className="w-28 shrink-0 text-slate-400">{label}</span>
        <span className={`min-w-0 flex-1 truncate ${warn ? "font-semibold text-amber-700" : ok ? "text-slate-700" : "text-slate-600"}`}>
          {ok && !warn ? <span className="text-emerald-600">✓ </span> : null}{summary}
        </span>
        {can && <span className={`shrink-0 text-[10px] text-slate-400 transition-transform ${open ? "rotate-90" : ""}`}>◀</span>}
      </button>
      {can && open && <div className="mt-2 pr-[124px] text-[13px] text-slate-600 max-sm:pr-0">{children}</div>}
    </div>
  );
}
