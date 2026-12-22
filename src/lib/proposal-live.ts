import type { ProposalBlock, ProposalData } from "@/types";

/* What the quote page (/p/[id]) works out from a quote the bots saved. */

/** the stay's dates, from the first two ISO dates written in the quote ("2027-03-18 – 2027-03-25") */
export function quoteDates(data: Pick<ProposalData, "sections">): { checkin: string; checkout: string } | null {
  const row = data.sections.flatMap(s => s.blocks)
    .flatMap(b => (b.type === "summary" || b.type === "kv" ? b.rows : [])).find(r => /תאריכים/.test(r[0] ?? ""));
  const [checkin, checkout] = (row ?? []).slice(1).join(" ").match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  return checkin && checkout && checkin < checkout ? { checkin, checkout } : null;
}

export type Missing = "flight" | "skipass" | "transfer";
/** The apartment page with the quote's dates and people, the whole deal ticked (and what the quote already had). */
export function fullDealHref(aptHref: string, dates: { checkin: string; checkout: string }, guests: number, o: { equipment?: boolean; passText?: string } = {}): string {
  const p = new URLSearchParams({ checkin: dates.checkin, checkout: dates.checkout, guests: String(guests), deal: "full", flight: "1" });
  if (o.equipment) p.set("equip", "1");
  if (o.passText && /ואל טורנס/.test(o.passText) && !/שלושת|3 העמקים/.test(o.passText)) p.set("pass", "val_thorens");
  return `${aptHref}?${p}`;
}

/** The right to cancel within 14 days needs more than 7 working days before the stay, also for someone who cancels on the 14th day; 35 days leave room for both. */
export function canStillCancel(checkin: string, today: string): boolean {
  return (Date.parse(checkin) - Date.parse(today)) / 86400000 >= 35;
}

/**
 * For our own apartments the bots wrote the number of beds as "חדרי שינה"
 * ("4" for a 22 m² studio). That row is taken out of the sections about them.
 */
export function withoutBedCount(data: ProposalData, ownNames: string[]): ProposalData {
  const own = ownNames.map(n => n.trim()).filter(Boolean);
  const drop = (b: ProposalBlock): ProposalBlock => (b.type === "kv" || b.type === "summary" ? { ...b, rows: b.rows.filter(r => r[0] !== "חדרי שינה") } : b);
  return {
    ...data,
    sections: data.sections.map(s => (/על הדירה/.test(s.heading) && own.some(n => s.heading.includes(n)) ? { ...s, blocks: s.blocks.map(drop) } : s)),
  };
}
