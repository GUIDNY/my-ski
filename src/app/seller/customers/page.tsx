"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dmy, showPhone, Panel, Pill, PageHead, SearchBox, Segmented, Empty } from "@/components/seller-ui";
import { IconStar } from "@/components/seller/icons";

/*
 * The seller's customers: everyone he wrote to, everyone who ordered through him,
 * and people he added himself. A star keeps someone on top, a note is for him only.
 */
type Customer = {
  phone: string; name: string; seller: string; saved: boolean; note: string; addedAt: string;
  lead: string | null; channel: string | null; status: string | null; lastAt: string | null; lastMessage: string | null;
  orders: number; spent: number; share: number;
};

export default function SellerCustomers() {
  const [list, setList] = useState<Customer[] | null>(null);
  const [q, setQ] = useState("");
  const [onlySaved, setOnlySaved] = useState<"all" | "saved">("all");
  const [add, setAdd] = useState({ name: "", phone: "", note: "" });
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  // Idan sees every seller's customers read-only (the stars and notes are the seller's)
  const [canEdit, setCanEdit] = useState(false);

  const load = useCallback(async () => {
    const j = await authFetch("/api/seller/customers").then(r => r.json()).catch(() => null);
    if (j?.ok) { setList(j.customers); setCanEdit(!!j.canEdit); } else setMsg("לא הצלחתי לטעון את הלקוחות.");
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const save = async (body: Record<string, unknown>) => {
    const r = await authFetch("/api/seller/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => null);
    if (!r?.ok) setMsg(r?.error === "phone" ? "צריך מספר טלפון תקין" : "לא נשמר, נסו שוב");
    await load();
    return !!r?.ok;
  };

  const shown = (list ?? []).filter(c => (onlySaved === "all" || c.saved) && (!q || [c.name, c.phone, c.note, c.lastMessage].some(v => String(v || "").toLowerCase().includes(q.toLowerCase()))));

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      <PageHead title="לקוחות" sub="כל מי שדיברת איתו או הזמין דרכך. כוכב שומר לקוח למעלה, וההערה רק בשבילך.">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <Segmented value={onlySaved} onChange={setOnlySaved} options={[["all", "כולם"], ["saved", "שמורים"]]} />
          <div className="flex-1 md:flex-none"><SearchBox value={q} onChange={setQ} placeholder="חיפוש…" /></div>
          {canEdit && <button type="button" onClick={() => { setAdding(v => !v); setMsg(""); }} className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-bold">+ לקוח</button>}
        </div>
      </PageHead>

      {canEdit && adding && (
        <form onSubmit={async e => { e.preventDefault(); setMsg(""); if (await save({ ...add, saved: true })) { setAdd({ name: "", phone: "", note: "" }); setAdding(false); setMsg("הלקוח נוסף"); } }}
          className="rounded-2xl border border-line bg-white p-4 mb-4 grid grid-cols-2 md:flex md:flex-wrap gap-2 items-center">
          <input autoFocus value={add.name} onChange={e => setAdd(a => ({ ...a, name: e.target.value }))} placeholder="שם" className="md:flex-1 md:min-w-[140px] h-11 rounded-xl border border-line-strong px-3 text-[15px]" />
          <input value={add.phone} onChange={e => setAdd(a => ({ ...a, phone: e.target.value }))} placeholder="טלפון" dir="ltr" inputMode="tel" required className="md:w-[160px] h-11 rounded-xl border border-line-strong px-3 text-[15px]" />
          <input value={add.note} onChange={e => setAdd(a => ({ ...a, note: e.target.value }))} placeholder="הערה" className="col-span-2 md:flex-[2] md:min-w-[180px] h-11 rounded-xl border border-line-strong px-3 text-[15px]" />
          <button className="h-11 px-5 rounded-xl bg-accent text-white text-sm font-bold">הוספה</button>
          <button type="button" onClick={() => setAdding(false)} className="h-11 px-3 text-sm font-bold text-muted">ביטול</button>
        </form>
      )}
      {msg && <p className="mb-3 text-sm font-bold text-body">{msg}</p>}

      <Panel pad={false}>
        {!list ? <p className="p-5 text-sm text-muted">…</p> : shown.length === 0 ? <div className="p-4"><Empty>{q || onlySaved === "saved" ? "אין לקוחות שמתאימים לסינון." : "עוד אין לקוחות. כל לקוח שתכתבו לו מ״לידים ושיחות״ יופיע כאן."}</Empty></div> :
          shown.map(c => (
            <div key={c.phone || c.name} className="flex flex-col md:flex-row md:items-start gap-3 px-4 md:px-5 py-4 border-b border-line last:border-0">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <button type="button" disabled={!canEdit || !c.phone} onClick={() => save({ phone: c.phone, saved: !c.saved })} aria-pressed={c.saved} aria-label={c.saved ? "הסרה מהשמורים" : "שמירה"}
                  className={`w-10 h-10 -m-1 shrink-0 rounded-xl flex items-center justify-center ${c.saved ? "text-[#E8A317]" : "text-line-strong hover:text-muted"}`}>
                  <span className={c.saved ? "[&_svg]:fill-current" : ""}><IconStar size={22} /></span>
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><span className="font-bold text-ink">{c.name || "ללא שם"}</span>
                    {c.channel && <Pill cls={c.channel === "web" ? "bg-accent-soft text-accent" : "bg-ok-soft text-ok-text"}>{c.channel === "web" ? "אתר" : "WhatsApp"}</Pill>}
                  </div>
                  <div className="text-[12px] text-muted" dir="ltr">{showPhone(c.phone)}</div>
                  {c.lastMessage && <div className="text-[13px] text-body truncate mt-1">״{c.lastMessage}״ <span className="text-muted">· {dmy(c.lastAt)}</span></div>}
                  <div className="flex flex-wrap gap-2 mt-2">
                    {c.phone && <a href={`https://wa.me/${c.phone}`} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-lg bg-ok text-white text-[13px] font-bold flex items-center">וואטסאפ</a>}
                    {c.phone && <a href={`tel:+${c.phone}`} className="h-9 px-3 rounded-lg border border-line-strong text-[13px] font-bold text-ink flex items-center">התקשרות</a>}
                    {c.lead && <a href={`/seller/chats?lead=${encodeURIComponent(c.lead)}`} className="h-9 px-3 rounded-lg border border-line-strong text-[13px] font-bold text-ink flex items-center">השיחה</a>}
                  </div>
                </div>
              </div>
              <div className="text-sm md:text-left md:w-[150px] shrink-0">
                {c.orders > 0 ? <><div className="font-bold">{c.orders} {c.orders === 1 ? "הזמנה" : "הזמנות"} · {eur(c.spent)}</div><div className="text-ok font-bold text-[12px]">שלך {eur(c.share)}</div></> : <div className="text-[12px] text-muted">עוד לא הזמין</div>}
              </div>
              <textarea key={`${c.phone}-${c.note}`} defaultValue={c.note} disabled={!canEdit || !c.phone} rows={2} placeholder="הערה (רק לך)…" aria-label={`הערה על ${c.name || "הלקוח"}`}
                onBlur={e => { if (e.target.value !== c.note) save({ phone: c.phone, note: e.target.value }); }}
                className="md:w-[260px] rounded-xl border border-line-strong px-3 py-2 text-sm focus:outline-none focus:border-accent disabled:bg-soft" />
            </div>
          ))}
      </Panel>
    </div>
  );
}
