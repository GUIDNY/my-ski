// Line icons for the seller area (one stroke width, like Lucide), so no emoji act as icons.
type P = { size?: number; className?: string };
const base = (size = 20) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true });

export const IconCamp = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="m3 20 9-15 9 15H3Z" /><path d="m9 20 3-5 3 5" /></svg>;
export const IconChat = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>;
export const IconQuote = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>;
export const IconOrders = ({ size, className }: P) => <svg {...base(size)} className={className}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h3" /></svg>;
export const IconStar = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" /></svg>;
export const IconCalendar = ({ size, className }: P) => <svg {...base(size)} className={className}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
export const IconShuffle = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></svg>;
export const IconMore = ({ size, className }: P) => <svg {...base(size)} className={className}><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>;
export const IconBell = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>;
export const IconArrow = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M19 12H5M11 18l-6-6 6-6" /></svg>;
export const IconFlag = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>;
export const IconClock = ({ size, className }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const IconSpark = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>;
export const IconExit = ({ size, className }: P) => <svg {...base(size)} className={className}><path d="M10 17l-5-5 5-5M5 12h11M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /></svg>;
export const IconGift = ({ size, className }: P) => <svg {...base(size)} className={className}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></svg>;
