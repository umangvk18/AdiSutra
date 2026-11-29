import "server-only";
import { readSheet, appendRowWithGeneratedId, updateRowsByKey, withFreshReads } from "./sheets";
import { SHEET } from "./config";
import { normalizeSheetDate } from "../sheetDate";
import { listInventory } from "./inventory";
import type { Purchase, PurchaseSummary, PurchaseDetail, Saree } from "../types";

export type { Purchase, PurchaseSummary, PurchaseDetail };

function parsePurchase(row: Record<string, string>): Purchase {
  return {
    purchase_id: row.purchase_id,
    date: normalizeSheetDate(row.date),
    vendor: row.vendor,
    region: row.region,
    vendor_bill_no: row.vendor_bill_no ?? "",
    bill_total: Number(row.bill_total) || 0,
    extra_charges: Number(row.extra_charges) || 0,
    saree_count: Number(row.saree_count) || 0,
    bill_file_url: row.bill_file_url ?? "",
    notes: row.notes ?? "",
  };
}

function summarize(purchase: Purchase, linked: Saree[]): PurchaseSummary {
  return {
    ...purchase,
    sarees_added: linked.length,
    cost_added: linked.reduce((sum, s) => sum + s.cost_price, 0),
  };
}

/** All purchases, newest first, each with how many sarees are linked so far. */
export async function listPurchases(): Promise<PurchaseSummary[]> {
  const [rows, inventory] = await Promise.all([readSheet(SHEET.Purchases), listInventory()]);
  const byPurchase = new Map<string, Saree[]>();
  for (const s of inventory) {
    if (!s.purchase_id) continue;
    byPurchase.set(s.purchase_id, [...(byPurchase.get(s.purchase_id) ?? []), s]);
  }
  return rows
    .map(parsePurchase)
    .filter((p) => p.purchase_id)
    .map((p) => summarize(p, byPurchase.get(p.purchase_id) ?? []))
    .sort((a, b) =>
      a.date === b.date ? (a.purchase_id < b.purchase_id ? 1 : -1) : a.date < b.date ? 1 : -1
    );
}

export async function getPurchase(purchaseId: string): Promise<Purchase | null> {
  const rows = await readSheet(SHEET.Purchases);
  const row = rows.find((r) => r.purchase_id === purchaseId);
  return row ? parsePurchase(row) : null;
}

export async function getPurchaseDetail(purchaseId: string): Promise<PurchaseDetail | null> {
  const [purchase, inventory] = await Promise.all([getPurchase(purchaseId), listInventory()]);
  if (!purchase) return null;
  const sarees = inventory
    .filter((s) => s.purchase_id === purchaseId)
    .sort((a, b) => (a.saree_code < b.saree_code ? -1 : 1));
  return { purchase: summarize(purchase, sarees), sarees };
}

export type NewPurchaseInput = Omit<Purchase, "purchase_id">;

export async function createPurchase(input: NewPurchaseInput): Promise<Purchase> {
  const row = await appendRowWithGeneratedId(SHEET.Purchases, "purchase_id", "AS-P", 4, (id) => ({
    purchase_id: id,
    date: input.date,
    vendor: input.vendor,
    region: input.region,
    vendor_bill_no: input.vendor_bill_no,
    bill_total: input.bill_total,
    extra_charges: input.extra_charges,
    saree_count: input.saree_count,
    bill_file_url: input.bill_file_url,
    notes: input.notes,
  }));
  return parsePurchase(row as unknown as Record<string, string>);
}

/**
 * Links sarees that were added before (or without) a purchase to this one,
 * in a single write. Refuses -- writing nothing -- if any saree doesn't
 * exist or is already linked to a different purchase.
 */
export function linkSareesToPurchase(purchaseId: string, codes: string[]): Promise<number> {
  return withFreshReads(async () => {
    const unique = [...new Set(codes)];
    if (unique.length === 0) throw new Error("Pick at least one saree");
    const [purchase, inventory] = await Promise.all([getPurchase(purchaseId), listInventory()]);
    if (!purchase) throw new Error(`Purchase ${purchaseId} not found`);
    const byCode = new Map(inventory.map((s) => [s.saree_code, s]));
    for (const code of unique) {
      const saree = byCode.get(code);
      if (!saree) throw new Error(`Saree ${code} not found`);
      if (saree.purchase_id && saree.purchase_id !== purchaseId) {
        throw new Error(`${code} is already linked to ${saree.purchase_id}`);
      }
    }
    await updateRowsByKey(
      SHEET.Inventory,
      "saree_code",
      unique.map((code) => ({ key: code, patch: { purchase_id: purchaseId } }))
    );
    return unique.length;
  });
}
