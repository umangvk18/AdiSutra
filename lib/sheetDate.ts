// Client-safe. Normalizes a date cell read from the Google Sheet to
// YYYY-MM-DD.
//
// Most rows hold proper dates, but rows that were bulk-imported into the
// sheet stored them as raw spreadsheet serial numbers (days since
// 1899-12-30, e.g. "46029" = 2026-01-07). Read as text those broke sorting,
// stock-age maths and the Edit Saree date box, so every date read from the
// sheet goes through here. The sheet itself is left as-is.
export function normalizeSheetDate(value: string | undefined | null): string {
  const v = (value ?? "").trim();
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const serial = Math.floor(Number(v));
    // 30000..80000 = years ~1982..2118 -- anything else isn't a date serial.
    if (serial >= 30000 && serial <= 80000) {
      const ms = Date.UTC(1899, 11, 30) + serial * 86_400_000;
      return new Date(ms).toISOString().slice(0, 10);
    }
  }
  return v;
}
