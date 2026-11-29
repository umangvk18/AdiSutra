"use client";

import { useEffect, useState } from "react";
import type { PnlReport } from "@/lib/types";
import { loadCached } from "@/lib/clientCache";
import { PastSalesEditor } from "@/components/PastSalesEditor";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m: string) => MONTH_NAMES[Number(m.slice(5, 7)) - 1];

type PeriodKey = "month" | "lastMonth" | "3months" | "fy" | "all" | "custom";

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function periodRange(key: Exclude<PeriodKey, "custom">): { from: string; to: string } {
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

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "month", label: "This Month" },
  { key: "lastMonth", label: "Last Month" },
  { key: "3months", label: "3 Months" },
  { key: "fy", label: "This FY" },
  { key: "all", label: "All Time" },
  { key: "custom", label: "Custom" },
];

const rupees = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "");

export function PnlView() {
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [customFrom, setCustomFrom] = useState(() => periodRange("month").from);
  const [customTo, setCustomTo] = useState(() => ymd(new Date()));
  const [report, setReport] = useState<PnlReport | null | undefined>(undefined);
  const [reloadKey, setReloadKey] = useState(0);

  const range = period === "custom" ? { from: customFrom, to: customTo } : periodRange(period);
  const validRange = range.from && range.to && range.from <= range.to;

  useEffect(() => {
    if (!validRange) return;
    return loadCached<PnlReport>(`/api/pnl?from=${range.from}&to=${range.to}`, setReport);
  }, [range.from, range.to, validRange, reloadKey]);

  const line = (
    label: string,
    amount: number,
    opts: { sign?: "-" | "="; bold?: boolean; note?: string; color?: string; indent?: boolean } = {}
  ) => (
    <div
      className={`flex items-baseline justify-between py-2 text-sm ${
        opts.sign === "=" ? "border-t-2 border-gold/30" : "border-b border-gold/10"
      } ${opts.indent ? "pl-4" : ""}`}
    >
      <span className={opts.bold ? "font-semibold text-sage-dark" : "text-sage-dark/80"}>
        {opts.sign === "-" && <span className="mr-1 text-sage-dark/40">−</span>}
        {label}
        {opts.note && <span className="ml-1 text-xs text-sage-dark/50">{opts.note}</span>}
      </span>
      <span
        className={opts.bold ? "font-semibold" : "font-medium"}
        style={{ color: opts.color ?? (opts.bold ? "#33473F" : undefined) }}
      >
        {rupees(amount)}
      </span>
    </div>
  );

  return (
    <div className="flex flex-col gap-3 px-4 pb-6">
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              period === p.key ? "border-sage bg-sage text-cream" : "border-gold/30 bg-white text-sage-dark"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {period === "custom" && (
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="flex-1 rounded-lg border border-gold/30 bg-white px-2 py-2 text-sm"
          />
          <span className="text-sage-dark/50">to</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="flex-1 rounded-lg border border-gold/30 bg-white px-2 py-2 text-sm"
          />
        </div>
      )}

      {!validRange ? (
        <p className="p-6 text-center text-sage-dark/60">Pick a start date before the end date.</p>
      ) : report === undefined ? (
        <p className="p-8 text-center text-sage-dark/60">Loading...</p>
      ) : report === null ? (
        <p className="p-8 text-center text-sage-dark/70">Couldn&apos;t load the P&amp;L right now.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-gold/20 bg-white p-4 text-center">
              <p className="text-xs text-sage-dark/60">Net Profit</p>
              <p
                className="text-xl font-semibold"
                style={{ color: report.netProfit < 0 ? "#D98B5F" : "#4F7C6C" }}
              >
                {rupees(report.netProfit)}
              </p>
              <p className="text-xs text-sage-dark/50">{pct(report.netProfit, report.netSales)} of sales</p>
            </div>
            <div className="rounded-2xl border border-gold/20 bg-white p-4 text-center">
              <p className="text-xs text-sage-dark/60">Net Sales</p>
              <p className="text-xl font-semibold text-sage-dark">{rupees(report.netSales)}</p>
              <p className="text-xs text-sage-dark/50">
                {report.sareesSold} saree{report.sareesSold === 1 ? "" : "s"} · {report.billCount} bill
                {report.billCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-gold/20 bg-white px-4 py-2">
            {line("Gross Sales", report.grossSales, { note: "(full prices)" })}
            {line("Discounts", report.discounts, {
              sign: "-",
              note: report.discounts > 0 ? `(${pct(report.discounts, report.grossSales)} of gross)` : undefined,
              color: report.discounts > 0 ? "#D98B5F" : undefined,
            })}
            {line("Net Sales", report.netSales, { sign: "=", bold: true })}
            {line("Cost of Sarees Sold", report.costOfSarees, { sign: "-" })}
            {line("Gross Profit", report.grossProfit, {
              sign: "=",
              bold: true,
              note: report.netSales > 0 ? `(${pct(report.grossProfit, report.netSales)} margin)` : undefined,
            })}
            {report.expenses.map((l) => (
              <div key={l.label}>
                {line(l.label, l.amount, {
                  sign: "-",
                  indent: true,
                  color: l.amount === 0 ? "#33473F66" : undefined,
                })}
              </div>
            ))}
            {line("Net Profit", report.netProfit, {
              sign: "=",
              bold: true,
              color: report.netProfit < 0 ? "#D98B5F" : "#4F7C6C",
              note: report.netSales > 0 ? `(${pct(report.netProfit, report.netSales)} margin)` : undefined,
            })}
          </div>

          {report.pastMonths.length > 0 && (
            <p className="rounded-xl bg-sage/10 px-3 py-2 text-xs text-sage-dark/80">
              Includes {rupees(report.pastNetSales)} of sales from before the app (
              {report.pastMonths.map(monthName).join(", ")}), entered as monthly totals.
            </p>
          )}
          {report.uncollected > 0 && (
            <p className="rounded-xl bg-gold/10 px-3 py-2 text-xs text-sage-dark/80">
              Includes {rupees(report.uncollected)} from these bills that customers still owe.
            </p>
          )}
          {report.sareesMissingCost > 0 && (
            <p className="rounded-xl bg-terracotta/10 px-3 py-2 text-xs text-terracotta">
              {report.sareesMissingCost} sold saree{report.sareesMissingCost === 1 ? " has" : "s have"} no
              cost price, so profit here is overstated. Add the cost via Edit Saree.
            </p>
          )}
        </>
      )}

      <PastSalesEditor onSaved={() => setReloadKey((k) => k + 1)} />
    </div>
  );
}
