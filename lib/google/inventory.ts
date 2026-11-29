import "server-only";
import { readSheet, appendRowWithGeneratedId, updateRowByKey, withFreshReads } from "./sheets";
import { SHEET } from "./config";
import { normalizeSheetDate } from "../sheetDate";
import { guessColorFamily, isColorFamily } from "../families";
import type { Saree, SareeStatus } from "../types";

export type { Saree, SareeStatus };

function parseSaree(row: Record<string, string>): Saree {
  return {
    saree_code: row.saree_code,
    photo_url: row.photo_url,
    region: row.region,
    vendor: row.vendor,
    material: row.material,
    design_type: row.design_type,
    color: row.color,
    cost_price: Number(row.cost_price) || 0,
    selling_price: Number(row.selling_price) || 0,
    date_received: normalizeSheetDate(row.date_received),
    status: row.status === "Sold" ? "Sold" : "In Stock",
    date_sold: normalizeSheetDate(row.date_sold),
    bill_number: row.bill_number,
    purchase_id: row.purchase_id ?? "",
    color_family: isColorFamily(row.color_family) ? row.color_family : guessColorFamily(row.color),
    color_family_2: isColorFamily(row.color_family_2) ? row.color_family_2 : "",
  };
}

export type InventoryFilters = {
  status?: SareeStatus;
  region?: string;
  material?: string;
  design_type?: string;
  vendor?: string;
};

export async function listInventory(filters: InventoryFilters = {}): Promise<Saree[]> {
  const rows = await readSheet(SHEET.Inventory);
  return rows
    .map(parseSaree)
    .filter((s) => {
      if (filters.status && s.status !== filters.status) return false;
      if (filters.region && s.region !== filters.region) return false;
      if (filters.material && s.material !== filters.material) return false;
      if (filters.design_type && s.design_type !== filters.design_type) return false;
      if (filters.vendor && s.vendor !== filters.vendor) return false;
      return true;
    })
    .sort((a, b) => (a.date_received < b.date_received ? 1 : -1));
}

export async function getSareeByCode(code: string): Promise<Saree | null> {
  const rows = await readSheet(SHEET.Inventory);
  const row = rows.find((r) => r.saree_code === code);
  return row ? parseSaree(row) : null;
}

export type NewSareeInput = {
  photo_url: string;
  region: string;
  vendor: string;
  material: string;
  design_type: string;
  color: string;
  cost_price: number;
  selling_price: number;
  date_received: string;
  purchase_id?: string;
  color_family: string;
  color_family_2: string;
};

export async function createSaree(input: NewSareeInput): Promise<Saree> {
  const row = await appendRowWithGeneratedId(
    SHEET.Inventory,
    "saree_code",
    "AS-",
    4,
    (id) => ({
      saree_code: id,
      photo_url: input.photo_url,
      region: input.region,
      vendor: input.vendor,
      material: input.material,
      design_type: input.design_type,
      color: input.color,
      cost_price: input.cost_price,
      selling_price: input.selling_price,
      date_received: input.date_received,
      status: "In Stock",
      date_sold: "",
      bill_number: "",
      purchase_id: input.purchase_id ?? "",
      color_family: input.color_family,
      color_family_2: input.color_family_2,
    })
  );
  return parseSaree(row as unknown as Record<string, string>);
}

/** Section 9-style stock aging, condensed to one number: the average number
 * of days currently-In-Stock sarees have been sitting, rounded to the
 * nearest integer. */
export async function getAverageInventoryDays(): Promise<number> {
  const inStock = await listInventory({ status: "In Stock" });
  if (inStock.length === 0) return 0;

  const today = Date.now();
  const totalDays = inStock.reduce((sum, s) => {
    const received = new Date(s.date_received).getTime();
    if (Number.isNaN(received)) return sum;
    const days = Math.max(0, (today - received) / (1000 * 60 * 60 * 24));
    return sum + days;
  }, 0);

  return Math.round(totalDays / inStock.length);
}

export type UpdateSareeInput = {
  photo_url: string;
  region: string;
  vendor: string;
  material: string;
  design_type: string;
  color: string;
  cost_price: number;
  selling_price: number;
  date_received: string;
  purchase_id: string;
  color_family: string;
  color_family_2: string;
};

/**
 * Edits a saree's business fields (region/vendor/material/design/color/
 * prices/date/photo). Deliberately excludes status/date_sold/bill_number --
 * those stay fully automatic per Section 3.1 and are never hand-edited.
 * Already-recorded bills keep their own frozen price_at_sale snapshot, so
 * editing selling_price here has no effect on past sales.
 */
export class ConflictError extends Error {}

const EDITABLE_FIELDS = [
  "photo_url",
  "region",
  "vendor",
  "material",
  "design_type",
  "color",
  "cost_price",
  "selling_price",
  "date_received",
  "purchase_id",
  "color_family",
  "color_family_2",
] as const satisfies readonly (keyof UpdateSareeInput)[];

/**
 * `expected` is the saree as the editing phone first loaded it. If the live
 * sheet no longer matches (someone else saved this saree in the meantime),
 * the edit is refused with ConflictError instead of silently overwriting
 * their change.
 */
export function updateSaree(
  code: string,
  input: UpdateSareeInput,
  expected?: Partial<UpdateSareeInput>
): Promise<Saree> {
  return withFreshReads(async () => {
    if (expected) {
      const current = await getSareeByCode(code);
      if (!current) throw new Error(`Saree ${code} not found`);
      const changed = EDITABLE_FIELDS.some(
        (f) => expected[f] !== undefined && String(expected[f]) !== String(current[f])
      );
      if (changed) {
        throw new ConflictError(
          `${code} was just changed by someone else. Please go back, reopen it, and edit again.`
        );
      }
    }
    const ok = await updateRowByKey(SHEET.Inventory, "saree_code", code, input);
    if (!ok) throw new Error(`Saree ${code} not found`);
    const updated = await getSareeByCode(code);
    if (!updated) throw new Error(`Saree ${code} not found after update`);
    return updated;
  });
}
