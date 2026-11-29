import "server-only";
import { readSheet, appendRow, updateRowByKey, withFreshReads } from "./sheets";
import { SHEET } from "./config";
import { normalizeSheetDate } from "../sheetDate";
import type { PastSale } from "../types";

export type { PastSale };

function parsePastSale(row: Record<string, string>): PastSale {
  return {
    // Normally text like "2026-01"; tolerate a cell the sheet turned into a
    // date ("2026-01-01" or a serial number) too.
    month: normalizeSheetDate(row.month).slice(0, 7),
    net_sales: Number(row.net_sales) || 0,
    discounts: Number(row.discounts) || 0,
    cost_of_sarees: Number(row.cost_of_sarees) || 0,
    sarees_sold: Number(row.sarees_sold) || 0,
    notes: row.notes ?? "",
  };
}

/** All past-sales months, oldest first. */
export async function listPastSales(): Promise<PastSale[]> {
  const rows = await readSheet(SHEET.PastSales);
  return rows
    .map(parsePastSale)
    .filter((p) => /^\d{4}-\d{2}$/.test(p.month))
    .sort((a, b) => (a.month < b.month ? -1 : 1));
}

/** Adds a month, or replaces that month's figures if it's already there. */
export function savePastSale(input: PastSale): Promise<PastSale> {
  return withFreshReads(async () => {
    // Writes go in as USER_ENTERED, which would turn "2026-01" into a date.
    // A leading apostrophe makes Sheets keep it as plain text "2026-01".
    const row = { ...input, month: `'${input.month}` };
    const existing = await listPastSales();
    if (existing.some((p) => p.month === input.month)) {
      const ok = await updateRowByKey(SHEET.PastSales, "month", input.month, row);
      if (!ok) throw new Error(`Couldn't update ${input.month}`);
    } else {
      await appendRow(SHEET.PastSales, row);
    }
    return input;
  });
}
