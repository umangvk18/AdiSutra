"use client";

import { useEffect, useState } from "react";
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from "@/lib/types";
import { loadCached, apiSend } from "@/lib/clientCache";

function today() {
  return new Date().toISOString().slice(0, 10);
}

const CATEGORY_ICON: Record<ExpenseCategory, string> = {
  "Saree Work": "🧵",
  Travel: "✈️",
  Stay: "🏨",
  "Instagram Ads": "📣",
  Other: "📦",
};

const NAME_HINT: Record<ExpenseCategory, string> = {
  "Saree Work": "e.g. Fall Pico, blouse stitching",
  Travel: "e.g. Flight to Kolkata",
  Stay: "e.g. Hotel in Varanasi, 2 nights",
  "Instagram Ads": "e.g. Diwali collection boost",
  Other: "e.g. Packaging, courier",
};

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function ExpensesView() {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState<ExpenseCategory | "">("");

  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    return loadCached<{ expenses: Expense[] }>("/api/expenses", (d) =>
      setExpenses(d?.expenses ?? [])
    );
  }, [reloadKey]);

  const canSubmit = category && name.trim() && Number(amount) > 0 && date;

  async function handleAdd() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiSend("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, name, amount: Number(amount), notes, category }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to add expense");
      }
      setName("");
      setAmount("");
      setNotes("");
      setDate(today());
      setCategory(null);
      setShowAdd(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  async function changeCategory(expense: Expense, next: ExpenseCategory) {
    if (next === expense.category) return;
    // Show it straight away; reload from the sheet afterwards either way.
    setExpenses((prev) =>
      (prev ?? []).map((e) => (e.expense_id === expense.expense_id ? { ...e, category: next } : e))
    );
    const res = await apiSend(`/api/expenses/${expense.expense_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: next }),
    }).catch(() => null);
    if (!res?.ok) setError(`Couldn't change the category of "${expense.name}"`);
    setReloadKey((k) => k + 1);
  }

  const inputClass =
    "w-full rounded-xl border-2 border-gold/30 bg-white px-4 py-3 text-base text-sage-dark outline-none focus:border-sage";

  const shown = (expenses ?? []).filter((e) => !filter || e.category === filter);
  const total = shown.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="flex flex-col gap-3 px-4 pb-6">
      {!showAdd ? (
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="rounded-2xl bg-sage py-3 text-center font-medium text-cream"
        >
          + Add Expense
        </button>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border-2 border-gold/30 bg-white p-3">
          <p className="text-sm font-medium text-sage-dark/80">Category</p>
          <div className="flex flex-wrap gap-2">
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  category === c ? "border-sage bg-sage text-cream" : "border-gold/30 bg-cream text-sage-dark"
                }`}
              >
                {CATEGORY_ICON[c]} {c}
              </button>
            ))}
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={category ? NAME_HINT[category] : "What was it for?"}
            className={inputClass}
          />
          <input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount ₹"
            className={inputClass}
          />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className={inputClass}
          />
          {error && <p className="text-center text-terracotta">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleAdd}
              disabled={!canSubmit || submitting}
              className="flex-1 rounded-xl bg-sage py-3 font-medium text-cream disabled:opacity-50"
            >
              {submitting ? "Saving..." : category ? "Save Expense" : "Pick a category"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-xl border-2 border-gold/40 px-4 py-3 text-sage-dark"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {(["", ...EXPENSE_CATEGORIES] as const).map((c) => (
          <button
            key={c || "all"}
            onClick={() => setFilter(c)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
              filter === c ? "border-sage bg-sage text-cream" : "border-gold/30 bg-white text-sage-dark"
            }`}
          >
            {c ? `${CATEGORY_ICON[c]} ${c}` : "All"}
          </button>
        ))}
      </div>

      {!showAdd && error && <p className="text-center text-sm text-terracotta">{error}</p>}

      {expenses !== null && shown.length > 0 && (
        <p className="text-right text-sm text-sage-dark/70">
          {filter ? `${filter} total` : "Total"}:{" "}
          <span className="font-medium text-sage-dark">{rupees(total)}</span>
        </p>
      )}

      {expenses === null ? (
        <p className="p-8 text-center text-sage-dark/60">Loading...</p>
      ) : shown.length === 0 ? (
        <p className="p-8 text-center text-sage-dark/60">
          {filter ? `No ${filter} expenses yet.` : "No expenses logged yet."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((e) => (
            <div
              key={e.expense_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-gold/20 bg-white px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-sage-dark">{e.name}</p>
                <p className="text-xs text-sage-dark/60">
                  {e.date}
                  {e.notes && ` · ${e.notes}`}
                  {e.bill_number && ` · ${e.bill_number}`}
                </p>
                {/* Tap to re-tag the category. */}
                <select
                  value={e.category}
                  onChange={(ev) => changeCategory(e, ev.target.value as ExpenseCategory)}
                  aria-label="Category"
                  className="mt-1 rounded-full border border-gold/30 bg-cream px-2 py-0.5 text-xs text-sage-dark"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_ICON[c]} {c}
                    </option>
                  ))}
                </select>
              </div>
              <p className="shrink-0 font-medium text-terracotta">{rupees(e.amount)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
