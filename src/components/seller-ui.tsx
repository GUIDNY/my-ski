"use client";
// Shared pieces of the seller area screens: one calm look on every page.

export const eur = (n: number | null | undefined) => n == null ? "—" : `€${Math.round(n).toLocaleString("en-US")}`;
export const dmy = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  return isNaN(+d) ? "" : d.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "2-digit" });
};
export const dm = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  return isNaN(+d) ? "" : d.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" });
};
export const showPhone = (p: string) => !p ? "" : p.startsWith("972") ? "0" + p.slice(3).replace(/^(\d{2})(\d{3})(\d+)$/, "$1-$2-$3") : "+" + p;

export const ORDER_STATUS: Record<string, { label: string; cls: string }> = {
  approved: { label: "שולם", cls: "bg-ok-soft text-ok-text" },
  hold: { label: "פיקדון", cls: "bg-[#FFF7E0] text-[#8A5A00]" },
  awaiting: { label: "לא שילם", cls: "bg-warn-soft text-warn" },
  cancelled: { label: "בוטל", cls: "bg-soft text-muted" },
};

export function Pill({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${cls}`}>{children}</span>;
}

/** a white block with an optional title row */
export function Panel({ title, action, children, className = "", pad = true }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`min-w-0 rounded-2xl bg-white border border-line ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 px-4 md:px-5 pt-4 pb-3">
          {title && <h2 className="font-display font-extrabold text-[17px] text-ink">{title}</h2>}
          {action}
        </div>
      )}
      <div className={pad ? "px-4 md:px-5 pb-4 md:pb-5" : ""}>{children}</div>
    </section>
  );
}

/** a row of numbers in one block (not a grid of identical cards) */
export function StatRow({ items }: { items: { k: string; v: string; s?: string; tone?: "good" | "warn" | "muted"; href?: string }[] }) {
  return (
    <div className="rounded-2xl bg-white border border-line grid grid-cols-2 md:flex md:divide-x md:divide-x-reverse divide-line overflow-hidden">
      {items.map((c, i) => {
        const inner = (
          <>
            <div className="text-[12px] font-bold text-muted">{c.k}</div>
            <div className={`font-display text-[22px] md:text-2xl font-extrabold tabular-nums mt-0.5 ${c.tone === "good" ? "text-ok" : c.tone === "warn" ? "text-warn" : c.tone === "muted" ? "text-muted" : "text-ink"}`}>{c.v}</div>
            {c.s && <div className="text-[12px] text-muted mt-0.5">{c.s}</div>}
          </>
        );
        const cls = `md:flex-1 px-4 py-3.5 ${i % 2 ? "" : "max-md:border-l"} ${i >= 2 ? "max-md:border-t" : ""} border-line`;
        return c.href
          ? <a key={c.k} href={c.href} className={`${cls} hover:bg-soft transition-colors`}>{inner}</a>
          : <div key={c.k} className={cls}>{inner}</div>;
      })}
    </div>
  );
}

/** kept for older screens: one number */
export function Stat({ k, v, s, tone }: { k: string; v: string; s?: string; tone?: "good" | "warn" | "gold" }) {
  return <StatRow items={[{ k, v, s, tone: tone === "gold" ? "good" : tone }]} />;
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-4 md:mb-5">
      <div className="min-w-0">
        <h1 className="font-display text-[22px] md:text-[26px] font-extrabold text-ink leading-tight">{title}</h1>
        {sub && <p className="text-sm text-body mt-1">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      className="w-full md:w-[240px] h-11 rounded-xl border border-line-strong bg-white px-4 text-[15px] md:text-sm focus:outline-none focus:border-accent" />
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-line-strong bg-white p-0.5">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" onClick={() => onChange(v)}
          className={`h-9 px-3 rounded-[10px] text-sm font-bold whitespace-nowrap ${value === v ? "bg-ink text-white" : "text-body hover:text-ink"}`}>{label}</button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl bg-soft px-4 py-5 text-sm text-body text-center">{children}</div>;
}
