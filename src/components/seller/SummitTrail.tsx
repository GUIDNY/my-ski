"use client";

/*
 * "המסלול שלי": a piste-map style mountain. The flags are milestones of PAID orders
 * (1, 3, 5, 10, 25, then every 25); the skier stands where the seller really is.
 * Nothing here is a score: it's only the count of paid orders.
 * The trail climbs from the bottom right (start) to the summit on the left (RTL).
 */

export const MILESTONES = [1, 3, 5, 10, 25, 50, 75, 100, 150, 200];

/** the 5 flags shown now: the window that holds the next milestone */
export function trailWindow(paid: number): number[] {
  const all = [...MILESTONES];
  while (all[all.length - 1] <= paid + 50) all.push(all[all.length - 1] + 50);
  const next = all.findIndex(m => m > paid);
  const start = Math.max(0, Math.min(next - 2, all.length - 5));
  return all.slice(start, start + 5);
}
export const nextMilestone = (paid: number) => trailWindow(paid).find(m => m > paid) ?? paid + 1;

// the route on the slope, in the SVG's own units (bottom right → summit left)
const ROUTE: [number, number][] = [[742, 262], [664, 238], [600, 246], [540, 214], [470, 198], [420, 160], [356, 150], [300, 112], [238, 92], [196, 58]];
const segLen = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
const total = segLen.reduce((a, b) => a + b, 0);
function at(t: number): [number, number] {
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segLen.length; i++) {
    if (d <= segLen[i]) { const k = d / segLen[i]; return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k]; }
    d -= segLen[i];
  }
  return ROUTE[ROUTE.length - 1];
}

export default function SummitTrail({ paid }: { paid: number }) {
  const flags = trailWindow(paid);
  // the flags sit at 18%..100% of the trail; the start (0 orders, or the previous milestone) at 0
  const before = MILESTONES.filter(m => m < flags[0]).pop() ?? 0;
  const stops = [before, ...flags];
  const pos = (n: number) => {
    const i = stops.findIndex(s => s >= n);
    if (i <= 0) return 0;
    const t0 = i === 1 ? 0 : 0.18 + ((i - 2) / (flags.length - 1)) * 0.82;
    const t1 = 0.18 + ((i - 1) / (flags.length - 1)) * 0.82;
    return t0 + (t1 - t0) * ((n - stops[i - 1]) / (stops[i] - stops[i - 1]));
  };
  const me = at(pos(Math.min(paid, flags[flags.length - 1])));
  const done = pos(Math.min(paid, flags[flags.length - 1]));
  const routeD = "M" + ROUTE.map(p => p.join(",")).join(" L");

  return (
    <svg viewBox="0 0 800 300" className="w-full h-auto block" role="img" aria-label={`המסלול: ${paid} הזמנות ששולמו`}>
      <defs>
        <linearGradient id="st-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C6DDF4" /><stop offset=".7" stopColor="#EEF5FC" /></linearGradient>
        <clipPath id="st-done"><rect x={me[0] - 2} y="0" width="800" height="300" /></clipPath>
      </defs>
      <rect width="800" height="300" fill="url(#st-sky)" />
      <circle cx="96" cy="46" r="70" fill="#FFF6E5" opacity=".55" />
      <circle cx="96" cy="46" r="16" fill="#FFE7B8" opacity=".9" />
      {/* far range */}
      <path d="M0 160 L48 128 L86 140 L140 96 L176 118 L236 84 L282 112 L330 92 L388 126 L452 98 L506 120 L566 88 L626 116 L690 96 L748 122 L800 108 L800 300 L0 300 Z" fill="#B7CBE1" />
      <path d="M140 96 L156 106 L148 108 L162 116 L176 118 L158 104 Z M236 84 L252 96 L244 98 L262 106 L250 102 Z M566 88 L584 102 L574 102 L592 110 Z M690 96 L706 106 L698 108 L716 114 Z" fill="#F4F8FC" opacity=".9" />
      {/* the main massif: lit snow on the right, rock shade on the left */}
      <path d="M0 300 L0 214 L70 170 L124 116 L168 74 L196 40 L226 70 L262 92 L300 86 L344 112 L404 140 L470 160 L560 176 L660 206 L800 226 L800 300 Z" fill="#FFFFFF" />
      <path d="M196 40 L168 74 L124 116 L70 170 L0 214 L0 238 L60 206 L112 172 L142 138 L170 110 L188 80 L200 66 Z" fill="#9DB4CF" />
      <path d="M196 40 L206 62 L198 84 L212 100 L204 122 L222 112 L232 132 L244 118 L262 92 L226 70 Z" fill="#C9D8EA" />
      <path d="M300 86 L318 104 L310 118 L332 124 L344 112 Z" fill="#D5E2EF" />
      {/* piste shadows on the slope */}
      <path d="M800 240 C700 226 620 238 560 226 C520 218 470 206 430 186" fill="none" stroke="#DCE7F3" strokeWidth="10" strokeLinecap="round" />
      <path d="M800 270 C720 262 650 276 590 262" fill="none" stroke="#E6EEF7" strokeWidth="14" strokeLinecap="round" />
      {/* forest */}
      {[[612, 266], [626, 260], [640, 270], [654, 262], [566, 280], [580, 272], [700, 282], [716, 274], [730, 284], [40, 262], [56, 254], [72, 266], [470, 286], [486, 278], [502, 288], [292, 278], [306, 270]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 22} L${x + 8} ${y - 8} L${x + 4} ${y - 8} L${x + 9} ${y} L${x - 9} ${y} L${x - 4} ${y - 8} L${x - 8} ${y - 8} Z`} fill={i % 3 ? "#35614F" : "#284D3F"} />
      ))}
      {/* lift */}
      <path d="M770 252 L548 112" stroke="#51607A" strokeWidth="1.1" opacity=".55" />
      {[[770, 252], [659, 182], [548, 112]].map(([x, y], i) => <path key={i} d={`M${x} ${y} L${x} ${y + 22} M${x - 5} ${y} L${x + 5} ${y}`} stroke="#51607A" strokeWidth="2" opacity=".6" />)}
      {[[714, 217], [603, 147]].map(([x, y], i) => <path key={i} d={`M${x} ${y} L${x} ${y + 6} M${x - 4} ${y + 6} L${x + 4} ${y + 6} L${x + 4} ${y + 11} L${x - 4} ${y + 11} Z`} stroke="#51607A" strokeWidth="1.4" fill="#fff" opacity=".7" />)}
      {/* the base camp chalet at the start */}
      <g transform="translate(756 268)">
        <path d="M-16 0 L-16 -12 L16 -12 L16 0 Z" fill="#8A5A3B" />
        <path d="M-21 -11 L0 -26 L21 -11 Z" fill="#B33A06" />
        <path d="M-18 -12 L0 -24 L18 -12" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="-10" y="-9" width="6" height="5" fill="#FFE7B8" /><rect x="4" y="-9" width="6" height="5" fill="#FFE7B8" />
      </g>
      {/* the trail: the part already skied is solid blue, the rest dashed */}
      <path d={routeD} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
      <path d={routeD} fill="none" stroke="#1652F0" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" strokeLinejoin="round" opacity=".45" />
      <path d={routeD} fill="none" stroke="#1652F0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" clipPath="url(#st-done)" style={{ display: done > 0 ? undefined : "none" }} />
      {/* flags */}
      {flags.map((m, i) => {
        const [x, y] = at(0.18 + (i / (flags.length - 1)) * 0.82);
        const reached = paid >= m;
        return (
          <g key={m}>
            <circle cx={x} cy={y} r="4.5" fill={reached ? "#1652F0" : "#fff"} stroke="#1652F0" strokeWidth="2" />
            <path d={`M${x} ${y} L${x} ${y - 34}`} stroke="#0B1B33" strokeWidth="1.6" />
            <path d={`M${x} ${y - 34} L${x + 26} ${y - 34} L${x + 26} ${y - 17} L${x} ${y - 17} Z`} fill={reached ? "#1652F0" : "#fff"} stroke="#1652F0" strokeWidth="1.5" />
            <text x={x + 13} y={y - 21.5} textAnchor="middle" fontSize="11" fontWeight="800" fill={reached ? "#fff" : "#1652F0"} style={{ fontFamily: "var(--font-rubik), system-ui" }}>{m}</text>
          </g>
        );
      })}
      {/* the skier */}
      <g transform={`translate(${me[0]} ${me[1] - 6})`} className="st-skier">
        <ellipse cx="0" cy="10" rx="14" ry="3" fill="#0B1B33" opacity=".12" />
        <path d="M-15 8 L13 4" stroke="#0B1B33" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M-3 6 L-1 -6 L6 -14" stroke="#0B1B33" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-1 -6 L-8 -16" stroke="#E8651A" strokeWidth="5" strokeLinecap="round" />
        <circle cx="-9" cy="-22" r="4.2" fill="#E8651A" />
        <path d="M-6 -12 L6 -6" stroke="#51607A" strokeWidth="1.4" strokeLinecap="round" />
      </g>
      {paid === 0 && <text x="700" y="294" textAnchor="middle" fontSize="12" fontWeight="700" fill="#51607A" style={{ fontFamily: "var(--font-heebo), system-ui" }}>כאן מתחילים</text>}
    </svg>
  );
}
