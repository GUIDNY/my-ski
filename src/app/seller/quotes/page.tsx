"use client";
import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dmy, showPhone, Panel, StatRow, PageHead, SearchBox, Segmented, Empty } from "@/components/seller-ui";

/*
 * The quotes sent lately (the bot's and Idan's), each with its estimated profit and
 * what the seller would get if it closes. A possible share is never shown as money earned.
 */
type Quote = { id: string; number: string; client: string; phone: string; status: string; createdAt: string; title: string; total: number; profit: number | null; share: number | null };

export default function SellerQuotes() {
  const [list, setList] = useState<Quote[] | null>(null);
  const [rate, setRate] = useState(0);
  const [days, setDays] = useState(30);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    authFetch(`/api/seller/quotes?days=${days}`).then(r => r.json()).then(j => {
      if (j?.ok) { setList(j.quotes); setRate(j.rate); setErr(""); } else setErr("לא הצלחתי לטעון את ההצעות.");
    }).catch(() => setErr("לא הצלחתי לטעון את ההצעות."));
  }, [days]);

  const shown = (list ?? []).filter(x => !q || [x.client, x.phone, x.number, x.title].some(v => String(v || "").toLowerCase().includes(q.toLowerCase())));
  const sum = (f: (x: Quote) => number | null) => shown.reduce((s, x) => s + (f(x) ?? 0), 0);

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      <PageHead title="הצעות מחיר" sub={rate ? `כל הצעה עם הרווח המשוער, ומה יהיה החלק שלך (${Math.round(rate * 100)}%) אם היא תיסגר.` : "כל הצעה עם הרווח המשוער."}>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <Segmented value={days} onChange={n => { setList(null); setDays(n); }} options={[[7, "7 ימים"], [30, "30 יום"], [90, "90 יום"]]} />
          <div className="flex-1 md:flex-none"><SearchBox value={q} onChange={setQ} placeholder="חיפוש שם, טלפון, מספר…" /></div>
        </div>
      </PageHead>
      {err && <p className="mb-3 text-sm font-bold text-danger">{err}</p>}
      {list && (
        <div className="mb-4 md:mb-5">
          <StatRow items={[
            { k: "הצעות", v: String(shown.length) },
            { k: "שווי ההצעות", v: eur(sum(x => x.total)) },
            { k: "רווח משוער", v: eur(sum(x => x.profit)) },
            ...(rate ? [{ k: "החלק שלך אם כולן ייסגרו", v: eur(sum(x => x.share)), s: "עוד לא כסף שהרווחת", tone: "muted" as const }] : []),
          ]} />
        </div>
      )}
      <Panel pad={false}>
        {!list ? <p className="p-5 text-sm text-muted">…</p> : shown.length === 0 ? <div className="p-4"><Empty>אין הצעות בתקופה הזו.</Empty></div> : (
          <>
            <div className="hidden md:grid grid-cols-[1.4fr_1.2fr_.8fr_.9fr_.8fr_70px] gap-3 px-5 py-2.5 text-[12px] font-bold text-muted border-b border-line bg-soft rounded-t-2xl">
              <span>הצעה</span><span>לקוח</span><span>סכום</span><span>רווח משוער</span><span>{rate ? "שלך אם תיסגר" : ""}</span><span />
            </div>
            {shown.map(x => (
              <div key={x.id} className="grid grid-cols-[1fr_auto] md:grid-cols-[1.4fr_1.2fr_.8fr_.9fr_.8fr_70px] gap-x-3 gap-y-1 items-center px-4 md:px-5 py-3.5 border-b border-line last:border-0 text-sm">
                <div className="min-w-0"><div className="font-bold text-ink">#{x.number}</div><div className="text-[12px] text-body truncate">{x.title}</div><div className="text-[11px] text-muted">{dmy(x.createdAt)}</div></div>
                <a href={`/p/${x.id}`} target="_blank" rel="noreferrer" className="md:hidden h-9 px-3 rounded-lg border border-line-strong text-sm font-bold text-accent flex items-center">פתיחה</a>
                <div className="min-w-0 col-span-2 md:col-span-1"><span className="font-bold">{x.client || "—"}</span>{x.phone && <a href={`https://wa.me/${x.phone}`} target="_blank" rel="noreferrer" className="mr-2 md:mr-0 md:block text-[12px] text-ok-text hover:underline" dir="ltr">{showPhone(x.phone)}</a>}</div>
                <div className="col-span-2 md:col-span-1 flex md:block gap-4 text-[13px] md:text-sm">
                  <span className="font-bold tabular-nums"><span className="md:hidden text-muted font-normal">סכום </span>{x.total ? eur(x.total) : "—"}</span>
                </div>
                <div className="hidden md:block tabular-nums">{x.profit == null ? <span className="text-[12px] text-muted">לא ידוע</span> : <b className={x.profit < 0 ? "text-danger" : "text-ink"}>{eur(x.profit)}</b>}</div>
                <div className="hidden md:block tabular-nums text-body">{rate ? (x.share == null ? "—" : eur(x.share)) : ""}</div>
                <div className="md:hidden col-span-2 text-[13px] text-body">רווח משוער {x.profit == null ? "לא ידוע" : eur(x.profit)}{rate && x.share != null ? ` · שלך אם תיסגר ${eur(x.share)}` : ""}</div>
                <a href={`/p/${x.id}`} target="_blank" rel="noreferrer" className="hidden md:block text-sm font-bold text-accent hover:underline">פתיחה</a>
              </div>
            ))}
          </>
        )}
      </Panel>
    </div>
  );
}
