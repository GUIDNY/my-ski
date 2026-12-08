"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { IconBed, IconSkis, IconCalendar, IconBus, IconHome } from "@/components/Icons";

const IconGrid = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
  </svg>
);

const IconKey = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="7.5" cy="15.5" r="4.5" /><path d="m14 12 6-6" /><path d="m18 8 2 2" /><path d="m11 9 3 3" />
  </svg>
);
const IconDoc = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M8 13h8M8 17h5" />
  </svg>
);
const IconBriefcase = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const IconChat = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
  </svg>
);

type L = { href: string; label: string; icon: React.ReactNode };

// what Idan uses every day: always on top
const main: L[] = [
  { href: "/admin/orders", label: "הזמנות ותשלומים", icon: <IconCalendar size={18} /> },
  { href: "/admin", label: "דשבורד", icon: <IconGrid size={18} /> },
  { href: "/admin/seasonal-properties", label: "דירות עונתיות", icon: <IconKey size={18} /> },
  { href: "/admin/chats", label: "לידים והודעות", icon: <IconChat size={18} /> },
  { href: "/admin/shifts", label: "משמרות", icon: <IconCalendar size={18} /> },
];

// everything else, under "עוד" (closed by default, remembers its state)
const more: L[] = [
  { href: "/seller/calendar", label: "לוח הזמנות", icon: <IconCalendar size={18} /> },
  { href: "/admin/apartments", label: "דירות", icon: <IconBed size={18} /> },
  { href: "/admin/agency-properties", label: "ניהול דירות סוכנות", icon: <IconBriefcase size={18} /> },
  { href: "/admin/season-rentals", label: "דירות סיזיונרים", icon: <IconSkis size={18} /> },
  { href: "/admin/hostel", label: "הוסטל מאיירהופן", icon: <IconHome size={18} /> },
  { href: "/admin/proposals", label: "הצעות מחיר (PDF)", icon: <IconDoc size={18} /> },
  { href: "/admin/quote-builder", label: "בונה הצעות (קבוצות)", icon: <IconDoc size={18} /> },
  { href: "/admin/sellers", label: "אנשי מכירות ויעדים", icon: <IconBriefcase size={18} /> },
  { href: "/admin/coupons", label: "קופונים", icon: <IconDoc size={18} /> },
  { href: "/admin/transfers", label: "הסעות", icon: <IconBus size={18} /> },
];

const isActive = (href: string, pathname: string) =>
  href === "/admin" ? pathname === "/admin" : href === "/seller" ? pathname === "/seller" : pathname.startsWith(href);

const KEY = "admin-nav-more";

export default function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() || "";
  const inMore = more.some(l => isActive(l.href, pathname));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem(KEY) === "1"; } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved state after hydration
    if (saved || inMore) setOpen(true);
  }, [inMore]);
  const toggle = () => setOpen(v => { const n = !v; try { localStorage.setItem(KEY, n ? "1" : "0"); } catch {} return n; });

  const item = (link: L, small = false) => {
    const active = isActive(link.href, pathname);
    return (
      <a key={link.href} href={link.href} onClick={onNavigate}
        className={`flex items-center gap-3 px-3.5 ${small ? "py-2" : "py-3"} rounded-xl text-sm font-semibold transition-all
          ${active
            ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
            : small ? "text-gray-400 hover:text-white hover:bg-white/5" : "text-gray-200 hover:text-white hover:bg-white/5"}`}>
        <span className={active ? "text-white" : "text-gray-500"}>{link.icon}</span>
        {link.label}
      </a>
    );
  };

  return (
    <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
      {main.map(l => item(l))}
      <div className="pt-3 mt-3 border-t border-white/10">
        <button type="button" onClick={toggle} aria-expanded={open}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold text-gray-400 hover:text-white hover:bg-white/5 transition-all">
          <span>עוד כלים ({more.length})</span>
          <span className={`transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
        </button>
        {open && <div className="space-y-0.5 mt-1">{more.map(l => item(l, true))}</div>}
      </div>
    </nav>
  );
}
