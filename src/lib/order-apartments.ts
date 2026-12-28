import type { createServerClient } from "./supabase-server";

export type OrderApt = { name: string; type: string; sqm: number; images: string[] };
type Row = { code: string; apartment_id?: string | null; apartment_name?: string | null; extra_apartment_id?: string | null; extra_apartment_name?: string | null };

/**
 * Every apartment of each order, by order code: the first, the extra one, and the 3rd, 4th…
 * that the admin saves as linked orders (ops.x_linked_to). Only what the guest sees:
 * no code or price of the linked orders.
 */
export async function orderApartments(db: ReturnType<typeof createServerClient>, orders: Row[]): Promise<Record<string, OrderApt[]>> {
  const codes = orders.map(o => o.code).filter(Boolean);
  if (!codes.length) return {};
  const { data: linked } = await db.from("orders")
    .select("apartment_id, apartment_name, extra_apartment_id, extra_apartment_name, main:ops->>x_linked_to")
    .in("ops->>x_linked_to", codes).neq("status", "cancelled").order("created_at", { ascending: true });
  const refs = (o: Omit<Row, "code">) => [
    { id: o.apartment_id, name: o.apartment_name }, { id: o.extra_apartment_id, name: o.extra_apartment_name },
  ].filter(r => r.id || r.name);
  const byCode = Object.fromEntries(orders.map(o => [o.code, [
    ...refs(o), ...(linked ?? []).filter(l => l.main === o.code).flatMap(refs),
  ]]));
  const ids = [...new Set(Object.values(byCode).flat().map(r => r.id).filter(Boolean))] as string[];
  const { data: apts } = ids.length ? await db.from("apartments").select("id, type, sqm, images").in("id", ids) : { data: [] };
  const info = new Map((apts ?? []).map(a => [a.id as string, a]));
  return Object.fromEntries(Object.entries(byCode).map(([code, list]) => [code, list.map(r => {
    const a = r.id ? info.get(r.id) : undefined;
    return { name: r.name || "", type: a?.type || "", sqm: Number(a?.sqm) || 0, images: ((a?.images as string[] | null) ?? []).slice(0, 12) };
  })]));
}
