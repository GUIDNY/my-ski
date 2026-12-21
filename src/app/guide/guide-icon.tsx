/* The icon of a guide, picked by the emoji the guide has in lib/guides.ts
   (the site shows line icons, not emoji). */
const PATHS: Record<string, React.ReactNode> = {
  mountain: <><path d="M3 20l6-10 4 6 2-3 6 7z" /><path d="M9 10l2-3 2 3" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /><path d="M8 14h2M14 14h2M8 17h2" /></>,
  plane: <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />,
  ticket: <><path d="M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2z" /><path d="M12 7v2M12 11v2M12 15v2" /></>,
  family: <><circle cx="8" cy="7" r="2.5" /><circle cx="16" cy="7" r="2.5" /><circle cx="12" cy="13" r="2" /><path d="M3.5 19a4.5 4.5 0 0 1 9 0M11.5 19a4.5 4.5 0 0 1 9 0" /></>,
  glass: <><path d="M7 3h10l-1 7a4 4 0 0 1-8 0z" /><path d="M12 14v6M8 21h8" /></>,
  home: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  route: <><circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" /></>,
  compare: <><path d="M12 3v18M5 21h14" /><path d="M5 7l-3 6a3 3 0 0 0 6 0z" /><path d="M19 7l-3 6a3 3 0 0 0 6 0z" /><path d="M5 7h14" /></>,
  bag: <><path d="M10 6V4.5a2 2 0 0 1 4 0V6" /><rect x="5.5" y="6" width="13" height="15" rx="4" /><rect x="8.5" y="13" width="7" height="5" rx="1.5" /><path d="M8.5 15.5h7" /></>,
  skis: <><path d="M4 21 15.5 4.2a1.6 1.6 0 0 1 2.6 1.6" /><path d="M8.5 21.5 19.6 7.4a1.6 1.6 0 0 1 2.4 1.9" /><path d="M8.6 13.6l2.2 1.6M12 15.4l2.2 1.6" /></>,
  group: <><circle cx="12" cy="7.5" r="2.5" /><circle cx="5.5" cy="9.5" r="2" /><circle cx="18.5" cy="9.5" r="2" /><path d="M7.5 19a4.5 4.5 0 0 1 9 0" /><path d="M2 18a3.5 3.5 0 0 1 5.2-3" /><path d="M22 18a3.5 3.5 0 0 0-5.2-3" /></>,
  // a Hanukkah menorah: the middle stem, two pairs of arms, a flame on each
  menorah: <><path d="M12 6v13M8 21h8M12 19v2" /><path d="M5 8v3a7 7 0 0 0 14 0V8" /><path d="M8.5 8v3a3.5 3.5 0 0 0 7 0V8" /><path d="M5 4.5v1M8.5 4.5v1M12 2.5v1M15.5 4.5v1M19 4.5v1" /></>,
  // a spring tulip (April)
  tulip: <><path d="M12 13v8" /><path d="M7 5l2.5 2.5L12 4l2.5 3.5L17 5v4a5 5 0 0 1-10 0z" /><path d="M12 18c-1.8-1.8-4-2.2-6-1.2 1.2 2 3.6 2.8 6 1.2zM12 18c1.8-1.8 4-2.2 6-1.2-1.2 2-3.6 2.8-6 1.2z" /></>,
  // the spring sun behind a cloud (Pesach)
  cloudSun: <><path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41" /><path d="M15.95 12.65a4 4 0 0 0-5.93-4.13" /><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z" /></>,
  // a stack of coins (a cheaper ski week)
  coins: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v4c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 10v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4" /><path d="M5 14v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4" /></>,
  // a folded map (the areas of the resort)
  map: <><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15M15 6v15" /></>,
  // a graduation cap (the semester break)
  cap: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" /><path d="M22 9v6" /></>,
  // a shield with a check mark (insurance)
  shield: <><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  // a snowflake (weather and snow)
  // a sled (things to do besides skiing)
  sled: <><path d="M3 15h15a3 3 0 0 0 3-3" /><path d="M5 18h14a2 2 0 0 0 2-2" /><path d="M7 15v3M15 15v3" /><path d="M6 15l2-5h7l2 5" /></>,
  // a snowboard with two bindings
  board: <g transform="rotate(35 12 12)"><rect x="9" y="2" width="6" height="20" rx="3" /><path d="M9 8h6M9 16h6" /></g>,
  // a car (driving to the resort)
  car: <><path d="M5 16V11l2-5h10l2 5v5" /><path d="M3 16h18v3H3z" /><path d="M5 11h14" /><circle cx="7.5" cy="19" r="1.5" /><circle cx="16.5" cy="19" r="1.5" /></>,
  // two candles (Shabbat and kosher food)
  candles: <><path d="M8 21V11h3v10M13 21V11h3v10" /><path d="M5 21h14" /><path d="M9.5 8.5c-1-1 0-2.5 0-3.5 1 1 1 2.5 0 3.5zM14.5 8.5c-1-1 0-2.5 0-3.5 1 1 1 2.5 0 3.5z" /></>,
  // a crescent moon (sleep and altitude)
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  // a heart (couples)
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  // a person with a walking stick (skiing at 60+)
  elder: <><circle cx="9.5" cy="4.5" r="2" /><path d="M9.5 7v6.5L7.5 21M9.5 13.5l2.5 7.5" /><path d="M9.5 9l4.5 3" /><path d="M14 12.5V21M14 12.5a1.8 1.8 0 0 1 3.6 0" /></>,
  // a warning triangle (off-piste and avalanche danger)
  warning: <><path d="M12 3 2 20h20z" /><path d="M12 10v4.5M12 17.2v.3" /></>,
  // a clock (lift opening hours)
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  // a wheelchair (adaptive skiing and accessibility)
  wheelchair: <><circle cx="10" cy="4" r="1.8" /><path d="M10 7v6h5l2.5 5.5" /><path d="M10 10h4.5" /><path d="M7 11.5a5 5 0 1 0 7.5 5.5" /></>,
  // a star (ESF ski levels and medals)
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  // a zigzag uphill track to a peak (ski touring)
  ascent: <><path d="M3 21l18-15" /><path d="M5 19h4l-2-3h5l-2-3h5l-2-3h4" /></>,
  // a ski helmet with a goggle strap (piste safety rules)
  helmet: <><path d="M4 16a8 8 0 0 1 16 0z" /><path d="M3 16h18v2.5H3z" /><path d="M8 11.5h8" /></>,
  // an hourglass (a short ski break)
  hourglass: <><path d="M6 3h12M6 21h12" /><path d="M7 3c0 5 10 5 10 9s-10 4-10 9" /><path d="M17 3c0 5-10 5-10 9s10 4 10 9" /></>,
  // a suitcase (flying with ski gear)
  luggage: <><rect x="5" y="7" width="14" height="13" rx="2" /><path d="M9 7V4h6v3" /><path d="M9 11v5M15 11v5" /><path d="M8 20v1.5M16 20v1.5" /></>,
  // a lightning bolt (a last-minute ski holiday)
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  // a compass (crossing the 3 Vallées from Val Thorens)
  compass: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  // headphones (skiing with teenagers)
  headphones: <><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></>,
  snowflake: <><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" /><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5" /><path d="M3.6 10.2l3.4-.9-.9-3.4M20.4 13.8l-3.4.9.9 3.4M3.6 13.8l3.4.9-.9 3.4M20.4 10.2l-3.4-.9.9-3.4" /></>,
  // sunglasses (sun and cold on the slopes)
  sunglasses: <><path d="M2 10h20" /><path d="M3 10l1 5a3 3 0 0 0 3 2.5h1a3 3 0 0 0 3-2.5l.5-3" /><path d="M21 10l-1 5a3 3 0 0 1-3 2.5h-1a3 3 0 0 1-3-2.5l-.5-3" /><path d="M11.5 12h1" /></>,
  // a smartphone (apps for the ski holiday)
  phone: <><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10.5 5.5h3M11 18.5h2" /></>,
  // a medical cross (doctor and pharmacy)
  medical: <><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" /></>,
  // city buildings (a stopover in Lyon)
  // a train (getting to Val Thorens by rail)
  train: <><rect x="6" y="3" width="12" height="14" rx="3" /><path d="M6 10h12" /><path d="M9 14h.01M15 14h.01" /><path d="M8 21l2-4M16 21l-2-4" /></>,
  city: <><path d="M3 21h18" /><path d="M5 21V10h5v11" /><path d="M10 21V4h6v17" /><path d="M16 21v-8h4v8" /><path d="M12.5 7.5h1M12.5 11h1M12.5 14.5h1M7 13h1M7 16.5h1" /></>,
};

const BY_EMOJI: Record<string, string> = {
  "🏔️": "mountain", "📅": "calendar", "✈️": "plane", "🎫": "ticket", "👨‍👩‍👧‍👦": "family",
  "🍻": "glass", "🏠": "home", "☀️": "sun", "⛷️": "route", "⚖️": "compare", "👥": "group", "🎒": "bag", "🎿": "skis", "🕎": "menorah", "🌤️": "cloudSun", "💰": "coins", "🗺️": "map", "❄️": "snowflake", "🎓": "cap", "🛡️": "shield", "💑": "heart", "🛷": "sled", "🏂": "board", "🚗": "car", "🌙": "moon", "🕯️": "candles", "🌷": "tulip", "🧓": "elder", "⚠️": "warning", "⏰": "clock", "♿": "wheelchair", "⭐": "star", "🧗": "ascent", "⛑️": "helmet", "⏳": "hourglass", "🧳": "luggage", "⚡": "bolt", "🧭": "compass", "🎧": "headphones", "😎": "sunglasses", "📱": "phone", "🏙️": "city", "🚆": "train", "🩺": "medical",
};

export default function GuideIcon({ emoji, size = 24 }: { emoji: string; size?: number }) {
  const path = PATHS[BY_EMOJI[emoji] ?? "mountain"];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
  );
}
