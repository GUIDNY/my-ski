import { issueTaxInvoiceFromReceipt, findDocIdByNumber } from "@/lib/morning";
import { dealDescription } from "@/lib/receipt-build";

type Rec = { id?: string; number?: string; url?: string; at?: string; auto?: boolean; manual?: boolean };
export type PayRow = { name?: string; amount?: string; currency?: string; method?: string; receipt?: Rec; tripDoc?: Rec; tripErr?: string };
type Order = Parameters<typeof dealDescription>[0] & { id: string; code?: string | null; customer_name?: string | null; customer_phone?: string | null };

/**
 * חשבונית מס (פטור) from one payer's receipt. Returns the updated row.
 * receiptNumber: for a receipt marked by hand (made outside the site) — we look
 * up its morning id so the invoice is linked and closes it.
 */
export async function invoiceRow(o: Order, r: PayRow, opts: { auto?: boolean; receiptNumber?: string } = {}): Promise<PayRow> {
  if (!r.receipt) throw new Error("אין קבלה בשורה הזאת");
  if (r.tripDoc) return r;
  if (!(Number(r.amount) > 0)) throw new Error("חסר סכום");
  const receipt: Rec = { ...r.receipt };
  if (!receipt.number && opts.receiptNumber) receipt.number = String(opts.receiptNumber).trim();
  if (!receipt.id && receipt.number) {
    const id = await findDocIdByNumber(receipt.number);
    if (!id) throw new Error(`לא מצאתי במורנינג קבלה מספר ${receipt.number}`);
    receipt.id = id;
  }
  if (!receipt.id) throw new Error("צריך את מספר הקבלה במורנינג");
  const doc = await issueTaxInvoiceFromReceipt({
    clientName: String(r.name || o.customer_name || "לקוח/ה"),
    clientPhone: String(o.customer_phone || "").trim() || undefined,
    amount: Number(r.amount),
    currency: r.currency === "EUR" ? "EUR" : "ILS",
    description: dealDescription(o),
    remarks: `הזמנה ${o.code} · skisharebook.com` + (receipt.number ? ` · חשבונית מס עבור קבלה ${receipt.number}` : ""),
    receiptId: receipt.id,
  });
  const out: PayRow = { ...r, receipt, tripDoc: { ...doc, at: new Date().toISOString(), ...(opts.auto ? { auto: true } : {}) } };
  delete out.tripErr;
  return out;
}
