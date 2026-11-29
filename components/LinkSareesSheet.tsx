"use client";

import { useEffect, useState } from "react";
import type { Purchase, Saree } from "@/lib/types";
import { photoProxySrc } from "@/lib/photoUrl";
import { getFresh, apiSend } from "@/lib/clientCache";

type Props = {
  purchase: Purchase;
  onClose: () => void;
  onLinked: () => void;
};

/** Pick already-added sarees (not yet on any purchase) and link them to this one. */
export function LinkSareesSheet({ purchase, onClose, onLinked }: Props) {
  const [sarees, setSarees] = useState<Saree[] | null>(null);
  const [onlyVendor, setOnlyVendor] = useState(true);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Live list -- what's already linked must be accurate here.
    getFresh("/api/inventory")
      .then((r) => r.json())
      .then((d) => setSarees(((d.items ?? []) as Saree[]).filter((s) => !s.purchase_id)))
      .catch(() => setError("Couldn't load sarees -- please try again."));
  }, []);

  const q = query.trim().toLowerCase();
  const shown = (sarees ?? [])
    .filter((s) => !onlyVendor || s.vendor === purchase.vendor)
    .filter((s) => {
      if (!q) return true;
      const digits = q.replace(/\D/g, "");
      return (
        s.saree_code.toLowerCase().includes(q) ||
        (digits.length > 0 && s.saree_code.replace(/\D/g, "").includes(digits)) ||
        s.material.toLowerCase().includes(q) ||
        s.color.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (a.date_received < b.date_received ? 1 : -1));

  function toggle(code: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await apiSend(`/api/purchases/${purchase.purchase_id}/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codes: [...picked] }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to link sarees");
      }
      onLinked();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full flex-col rounded-t-3xl bg-cream p-5"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-xl text-sage">Link sarees to {purchase.purchase_id}</h2>
          <button onClick={onClose} className="text-2xl text-sage-dark/60" aria-label="Close">
            ×
          </button>
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by code, material or color"
          className="mb-2 w-full rounded-lg border border-gold/30 bg-white px-3 py-2 text-sm text-sage-dark"
        />
        <label className="mb-3 flex items-center gap-2 text-sm text-sage-dark">
          <input
            type="checkbox"
            checked={onlyVendor}
            onChange={(e) => setOnlyVendor(e.target.checked)}
            className="h-4 w-4 accent-sage"
          />
          Only {purchase.vendor}&apos;s sarees
        </label>

        <div className="-mx-1 flex-1 overflow-y-auto px-1">
          {sarees === null && !error ? (
            <p className="p-6 text-center text-sage-dark/60">Loading...</p>
          ) : shown.length === 0 ? (
            <p className="p-6 text-center text-sage-dark/60">
              No unlinked sarees{onlyVendor ? ` from ${purchase.vendor}` : ""}.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {shown.map((s) => {
                const isPicked = picked.has(s.saree_code);
                return (
                  <button
                    key={s.saree_code}
                    onClick={() => toggle(s.saree_code)}
                    className={`overflow-hidden rounded-xl border bg-white text-left ${
                      isPicked ? "border-sage ring-2 ring-sage" : "border-gold/20"
                    }`}
                  >
                    <div className="relative h-20 w-full bg-blush/30">
                      {s.photo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoProxySrc(s.photo_url, 200)}
                          loading="lazy"
                          decoding="async"
                          alt={s.saree_code}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span
                        className={`absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 text-xs font-bold ${
                          isPicked ? "border-sage bg-sage text-cream" : "border-white bg-black/20 text-transparent"
                        }`}
                      >
                        ✓
                      </span>
                    </div>
                    <div className="p-1.5">
                      <p className="text-[11px] font-semibold text-sage-dark">{s.saree_code}</p>
                      <p className="text-[11px] text-sage-dark/60">
                        ₹{s.cost_price} · {s.date_received}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && <p className="mt-2 text-center text-terracotta">{error}</p>}
        <button
          onClick={save}
          disabled={picked.size === 0 || saving}
          className="mt-3 w-full rounded-2xl bg-sage py-4 text-lg font-medium text-cream disabled:opacity-50"
        >
          {saving ? "Linking..." : `Link ${picked.size} Saree${picked.size === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}
