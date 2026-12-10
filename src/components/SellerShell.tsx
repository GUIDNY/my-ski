"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { authFetch } from "@/lib/auth-fetch";
import { Brand } from "@/components/SiteHeader";
import { IconCamp, IconChat, IconQuote, IconOrders, IconStar, IconCalendar, IconMore, IconExit } from "@/components/seller/icons";

/*
 * The seller area (/seller): a salesperson from the sellers table, or Idan (who sees
 * every seller and decides whose orders are whose). The API checks again on every call.
 * A light frame: a quiet sidebar on desktop, a tab bar at the bottom on phones.
 */
const LINKS = [
  { href: "/seller", label: "ראשי", short: "ראשי", Icon: IconCamp, tab: true },
  { href: "/seller/chats", label: "לידים ושיחות", short: "שיחות", Icon: IconChat, tab: true },
  { href: "/seller/quotes", label: "הצעות מחיר", short: "הצעות", Icon: IconQuote, tab: false },
  // on phones the builder takes the quotes' place in the bottom bar (Idan, 10.12.2026)
  { href: "/seller/quote-builder", label: "בונה הצעות", short: "בונה הצעות", Icon: IconQuote, tab: true },
  { href: "/seller/orders", label: "הזמנות ורווח", short: "הזמנות", Icon: IconOrders, tab: true },
  { href: "/seller/customers", label: "לקוחות", short: "לקוחות", Icon: IconStar, tab: false },
  { href: "/seller/calendar", label: "לוח הזמנות", short: "לוח", Icon: IconCalendar, tab: false },
];

export default function SellerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const [more, setMore] = useState(false);
  const [who, setWho] = useState<{ state: "loading" | "ok" | "no"; name: string; admin: boolean }>({ state: "loading", name: "", admin: false });

  useEffect(() => {
    // the sellers table lives on the server (Idan edits it), so ask it who this is
    authFetch("/api/seller/me").then(r => r.json()).then(j => {
      setWho({ state: j?.admin || j?.seller ? "ok" : "no", name: j?.seller?.name || (j?.admin ? "מנהל" : ""), admin: !!j?.admin });
    }).catch(() => setWho({ state: "no", name: "", admin: false }));
  }, []);

  if (who.state === "loading") return <div className="min-h-screen bg-soft p-10 text-center text-muted" dir="rtl">רגע…</div>;
  if (who.state === "no") return (
    <div dir="rtl" className="min-h-screen flex items-center justify-center bg-soft p-6">
      <div className="text-center max-w-sm">
        <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-white border border-line flex items-center justify-center text-accent"><IconCamp size={28} /></div>
        <p className="font-display font-extrabold text-ink text-xl mb-1">אזור המכירות</p>
        <p className="text-body text-sm mb-5">מתחברים עם המייל שקיבל גישה לאזור הזה.</p>
        <a href="/auth?next=/seller" className="inline-block bg-accent hover:bg-accent-hover text-white font-bold px-6 py-3 rounded-xl">התחברות</a>
      </div>
    </div>
  );

  // lead assignment lives in the leads screen itself (the old /seller/assign page still works by its address)
  const links = LINKS;
  const isActive = (href: string) => href === "/seller" ? pathname === "/seller" : pathname.startsWith(href);
  const extraActive = links.some(l => !l.tab && isActive(l.href));

  return (
    <div dir="rtl" className="min-h-screen bg-soft text-ink">
      {/* phones: a small top bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-line flex items-center justify-between px-4">
        <Link href="/seller" className="flex items-center gap-2 font-display font-extrabold text-[17px]"><span className="text-accent"><IconCamp size={22} /></span>אזור המכירות</Link>
        <Link href="/" aria-label="SkiShare"><Brand small /></Link>
      </header>

      {/* desktop: a quiet sidebar */}
      <aside className="hidden lg:flex w-60 fixed right-0 top-0 bottom-0 z-30 flex-col bg-white border-l border-line">
        <div className="px-5 pt-6 pb-5">
          <Link href="/" aria-label="SkiShare"><Brand /></Link>
          <div className="mt-4 text-[13px] text-muted">אזור המכירות</div>
          <div className="font-display font-extrabold text-lg leading-tight">{who.name}</div>
        </div>
        <nav className="flex-1 px-3 space-y-0.5">
          {links.map(({ href, label, Icon }) => (
            <a key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={`flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] font-semibold transition-colors ${isActive(href) ? "bg-accent-soft text-accent" : "text-body hover:bg-soft hover:text-ink"}`}>
              <Icon size={19} />{label}
            </a>
          ))}
        </nav>
        <div className="p-3 border-t border-line space-y-0.5">
          {who.admin && <a href="/admin" className="flex items-center gap-3 h-10 px-3 rounded-xl text-sm font-semibold text-body hover:bg-soft"><IconExit size={18} />לאזור הניהול</a>}
          <Link href="/" className="flex items-center gap-3 h-10 px-3 rounded-xl text-sm font-semibold text-body hover:bg-soft"><IconExit size={18} />חזרה לאתר</Link>
        </div>
      </aside>

      <main className="lg:mr-60 min-h-screen pb-[calc(76px+env(safe-area-inset-bottom))] lg:pb-0">
        {who.admin && <div className="bg-warn-soft border-b border-[#F6D3BD] text-warn text-sm px-4 md:px-8 py-2">תצוגת מנהל: רואים את כל אנשי המכירות, ובהזמנות אפשר לקבוע של מי ההזמנה ומה הרווח.</div>}
        {children}
      </main>

      {/* phones: the tab bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-line pb-[env(safe-area-inset-bottom)]" aria-label="ניווט">
        <div className="grid grid-cols-5 h-[64px]">
          {links.filter(l => l.tab).map(({ href, short, Icon }) => (
            <a key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${isActive(href) ? "text-accent" : "text-muted"}`}>
              <Icon size={22} />{short}
            </a>
          ))}
          <button type="button" onClick={() => setMore(v => !v)} aria-expanded={more}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${more || extraActive ? "text-accent" : "text-muted"}`}>
            <IconMore size={22} />עוד
          </button>
        </div>
      </nav>
      {more && (
        <>
          <div className="lg:hidden fixed inset-0 z-40 bg-ink/30" onClick={() => setMore(false)} />
          <div className="lg:hidden fixed inset-x-0 bottom-0 z-50 rounded-t-3xl bg-white p-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mx-auto mb-3 w-10 h-1.5 rounded-full bg-line" />
            <div className="text-sm text-muted mb-2 px-1">{who.name}</div>
            {[...links.filter(l => !l.tab), ...(who.admin ? [{ href: "/admin", label: "לאזור הניהול", Icon: IconExit }] : []), { href: "/", label: "חזרה לאתר", Icon: IconExit }].map(({ href, label, Icon }) => (
              <a key={href} href={href} onClick={() => setMore(false)} className={`flex items-center gap-3 h-12 px-3 rounded-xl text-[16px] font-semibold ${isActive(href) && href.startsWith("/seller") ? "bg-accent-soft text-accent" : "text-ink hover:bg-soft"}`}>
                <Icon size={20} />{label}
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
