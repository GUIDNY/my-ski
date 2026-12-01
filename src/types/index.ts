export type Apartment = {
  id: string;
  name: string;
  type: string;
  beds: number;
  baths: number;
  sqm: number;
  max_guests?: number | null;
  map_url?: string | null;
  price_per_night: number;
  images: string[];
  amenities: string[];
  description: string;
  available: boolean;
  created_at: string;
  source?: string | null;
  source_ref?: string | null;
  source_price_per_night?: number | null;
  available_weeks?: { week: string; price: number }[] | null;
};

export type Booking = {
  id: string;
  apartment_id: string;
  check_in: string;
  check_out: string;
  guests: number;
  total_price: number;
  status: "pending" | "confirmed" | "cancelled";
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  add_ons: {
    ski_pass?: boolean;
    transfer?: boolean;
    flight?: boolean;
    insurance?: boolean;
    agent?: boolean;
  };
  created_at: string;
  apartment?: Apartment;
};

export type SkiPass = {
  id: string;
  name: string;
  duration_days: number;
  price: number;
  type: "adult" | "child" | "senior";
  available: boolean;
  area: "val_thorens" | "trois_vallees" | null;
};

export type Order = {
  id: string;
  code: string;
  apartment_id: string | null;
  apartment_name: string;
  area: string;
  checkin: string | null;
  checkout: string | null;
  guests: number;
  nights: number;
  ski_pass: boolean;
  transfer: boolean;
  equipment?: boolean;
  flight?: boolean;
  flight_price?: number | null;
  flight_details?: string | null;
  cancel: string;
  service: string;
  total_eur: number;
  status: "awaiting" | "hold" | "approved" | "cancelled";
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  payplus_transaction_uid?: string | null;
  amount_ils?: number | null;
  transfer_details?: string | null;
  group_id?: string | null;
  shares_total?: number | null;
  extra_apartment_id?: string | null;
  extra_apartment_name?: string | null;
  ops?: Record<string, unknown> | null;
  created_at: string;
};

// ── Branded PDF proposals (admin-built quote documents) ──────────
export type ProposalBlock =
  | { type: "banner"; text: string }
  | { type: "kv"; rows: [string, string][] }
  | { type: "summary"; rows: [string, string][] }
  | { type: "list"; items: string[] }
  | { type: "text"; text: string }
  | { type: "note"; text: string }
  | { type: "option"; label: string; text: string }
  | { type: "flight"; direction: "out" | "return"; date: string; from: string; to: string; airline: string; depart: string; arrive: string; nonstop: boolean; price: string; link?: string }
  | { type: "table"; header: string[]; rows: string[][]; total: string[] }
  | { type: "gallery"; urls: string[]; caption?: string }
  | { type: "payment"; label: string; url: string };

export type ProposalSection = { heading: string; blocks: ProposalBlock[] };

export type ProposalData = {
  title: string;
  subtitle: string;
  intro: string;
  sections: ProposalSection[];
  signature?: { heading: string; text: string; fields: string[] };
  /** the cover page of a quote (optional; read from the sections when missing) */
  hero?: ProposalHero;
  /** better apartments free on the same dates: the extra per person */
  upgrades?: { name: string; extraPerPerson: number; maxGuests?: number }[];
  /** the flight is priced by the group rule (lib/flight-margin); missing on older quotes */
  groupFlight?: boolean;
};

export type ProposalHero = {
  image?: string;
  /** e.g. "€481" */
  perPerson?: string;
  /** e.g. "€1,922" */
  total?: string;
  guests?: number;
  /** short facts: dates, nights, people */
  chips?: string[];
  /** what's in the price: apartment, skipass, transfer, equipment, flight */
  included?: ("apartment" | "skipass" | "transfer" | "equipment" | "flight")[];
  /** the link the QR code and the pay button open */
  payUrl?: string;
  /** e.g. "7.11.2026" */
  validUntil?: string;
  /** who the quote is for */
  clientName?: string;
};

export type ProposalStatus = "draft" | "sent" | "accepted" | "expired";

export type Proposal = {
  id: string;
  proposal_number: string | null;
  client_name: string;
  client_email: string;
  client_phone: string;
  status: ProposalStatus;
  valid_until: string | null;
  currency: string;
  data: ProposalData;
  created_at: string;
  updated_at: string;
};

export type SeasonRental = {
  id: string;
  name: string;
  area: string;
  beds: number;
  sleeps: number;
  price_per_month: number;
  monthly_prices?: Record<string, number> | null;
  min_months: number;
  available_from: string | null;
  available_to: string | null;
  images: string[];
  amenities: string[];
  description: string;
  available: boolean;
  created_at: string;
};
