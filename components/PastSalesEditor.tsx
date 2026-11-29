"use client";

import { useEffect, useState } from "react";
import type { PastSale } from "@/lib/types";
import { loadCached, apiSend } from "@/lib/clientCache";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Monthly sales totals for months before the app existed (no bills). They
 * feed the P&L and the Home sales chart. Saving a month that's already
 * there replaces its figures.
 */
export function PastSalesEditor({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PastSale[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [month, setMonth] = useState("");
  const [sales, setSales] = useState("");
  const [marginPct, setMarginPct] = useState("20");
  const [cost, setCost] = useState("");
  const [discounts, setDiscounts] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    return loadCached<{ pastSales: PastSale[] }>("/api/past-sales", (d) => setRows(d?.pastSales ?? []));
  }, [open, reloadKey]);

  /** Cost = sales x (1 - margin%), rounded. */
  function costFrom(salesValue: string, margin: string): string {
    const s = Number(salesValue);
    const m = Number(margin);
    if (!salesValue || !margin || !(s > 0) || !Number.isFinite(m)) return "";
    return String(Math.round(s * (1 - m / 100)));
  }

  function editRow(p: PastSale) {
    setMonth(p.month);
    setSales(String(p.net_sales));
    setCost(String(p.cost_of_sarees));
    setDiscounts(p.discounts ? String(p.discounts) : "");
    setMarginPct(
      p.net_sales > 0 ? String(Math.round((1 - p.cost_of_sarees / p.net_sales) * 1000) / 10) : "20"
    );
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await apiSend("/api/past-sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month,
          net_sales: Number(sales),
          cost_of_sarees: Number(cost),
          discounts: Number(discounts || 0),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to save");
      }
      setMonth("");
      setSales("");
      setCost("");
      setDiscounts("");
      setReloadKey((k) => k + 1);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  const inputClass = "w-full rounded-lg border border-gold/30 bg-white px-3 py-2 text-sm text-sage-dark";
  const canSave = /^\d{4}-\d{2}$/.test(month) && Number(sales) > 0 && cost !== "" && Number(cost) >= 0;

  return (
    <div className="rounded-2xl border border-gold/20 bg-white p-4">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between">
        <span className="text-sm font-medium text-sage-dark">Sales before the app (monthly totals)</span>
        <span className="text-sage-dark/50">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {rows === null ? (
            <p className="text-sm text-sage-dark/60">Loading...</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-sage-dark/60">No months entered yet.</p>
          ) : (
            <div className="flex flex-col">
              {rows.map((p) => (
                <button
                  key={p.month}
                  onClick={() => editRow(p)}
                  className="flex items-center justify-between border-b border-gold/10 py-2 text-left text-sm"
                >
                  <span className="text-sage-dark">{monthLabel(p.month)}</span>
                  <span className="text-sage-dark/70">
                    {rupees(p.net_sales)} <span className="text-xs text-sage-dark/40">· cost {rupees(p.cost_of_sarees)}</span>
                  </span>
                </button>
              ))}
              <p className="mt-1 text-xs text-sage-dark/50">Tap a month to change it.</p>
            </div>
          )}

          <div className="flex flex-col gap-2 rounded-xl bg-cream p-3">
            <p className="text-xs font-medium text-sage-dark/70">Add or update a month</p>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={inputClass} />
            <div className="flex gap-2">
              <input
                type="number"
                inputMode="decimal"
                value={sales}
                onChange={(e) => {
                  setSales(e.target.value);
                  const c = costFrom(e.target.value, marginPct);
                  if (c) setCost(c);
                }}
                placeholder="Sales ₹"
                className={inputClass}
              />
              <div className="flex w-28 items-center gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  value={marginPct}
                  onChange={(e) => {
                    setMarginPct(e.target.value);
                    const c = costFrom(sales, e.target.value);
                    if (c) setCost(c);
                  }}
                  aria-label="Margin %"
                  className={inputClass}
                />
                <span className="text-xs text-sage-dark/60">%&nbsp;margin</span>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                inputMode="decimal"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="Cost of sarees ₹"
                aria-label="Cost of sarees"
                className={inputClass}
              />
              <input
                type="number"
                inputMode="decimal"
                value={discounts}
                onChange={(e) => setDiscounts(e.target.value)}
                placeholder="Discounts ₹ (optional)"
                className={inputClass}
              />
            </div>
            {error && <p className="text-center text-sm text-terracotta">{error}</p>}
            <button
              onClick={save}
              disabled={!canSave || saving}
              className="rounded-xl bg-sage py-2 font-medium text-cream disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Month"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
