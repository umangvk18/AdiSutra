// Client-safe date-range presets shared by the P&L and Insights screens.

export type PeriodKey = "month" | "lastMonth" | "3months" | "fy" | "all" | "custom";

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function periodRange(key: Exclude<PeriodKey, "custom">): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case "month":
      return { from: ymd(new Date(y, m, 1)), to: ymd(now) };
    case "lastMonth":
      return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) };
    case "3months":
      return { from: ymd(new Date(y, m - 2, 1)), to: ymd(now) };
    case "fy": {
      // Indian financial year: 1 April - 31 March.
      const startYear = m >= 3 ? y : y - 1;
      return { from: ymd(new Date(startYear, 3, 1)), to: ymd(now) };
    }
    case "all":
      return { from: "2000-01-01", to: ymd(now) };
  }
}

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "month", label: "This Month" },
  { key: "lastMonth", label: "Last Month" },
  { key: "3months", label: "3 Months" },
  { key: "fy", label: "This FY" },
  { key: "all", label: "All Time" },
  { key: "custom", label: "Custom" },
];

/** ₹ with Indian digit grouping. */
export const rupees = (n: number) =>
  `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

/** Compact ₹ for chart labels: ₹1.2L, ₹45k. */
export function rupeesCompact(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${Math.round(n / 1000)}k`;
  return `₹${Math.round(n)}`;
}
