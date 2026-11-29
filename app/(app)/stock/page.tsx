"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Saree, AttributesByType } from "@/lib/types";
import { photoProxySrc } from "@/lib/photoUrl";
import { loadCached } from "@/lib/clientCache";
import { ShareSareesSheet } from "@/components/ShareSareesSheet";

// WhatsApp accepts at most 30 photos in one share.
const MAX_SHARE = 30;

type SortOption = "newest" | "oldest" | "id_asc" | "id_desc";

function sareeIdNumber(code: string): number {
  const digits = code.replace(/\D/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

export default function StockPage() {
  const [items, setItems] = useState<Saree[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [attributes, setAttributes] = useState<AttributesByType>({});
  const [status, setStatus] = useState("In Stock");
  const [region, setRegion] = useState("");
  const [material, setMaterial] = useState("");
  const [designType, setDesignType] = useState("");
  const [vendor, setVendor] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  // Select mode (for sharing on WhatsApp). Keyed by code, holding the saree
  // itself so a selection survives changing filters.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Map<string, Saree>>(new Map());
  const [sharing, setSharing] = useState(false);
  const [selectNote, setSelectNote] = useState<string | null>(null);

  useEffect(() => {
    return loadCached<{ attributes: AttributesByType }>("/api/attributes", (d) =>
      setAttributes(d?.attributes ?? {})
    );
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (region) params.set("region", region);
    if (material) params.set("material", material);
    if (designType) params.set("design_type", designType);
    if (vendor) params.set("vendor", vendor);
    return loadCached<{ items: Saree[] }>(`/api/inventory?${params.toString()}`, (d) => {
      // null = the server couldn't be reached / errored: say so, never pretend the stock is empty.
      setLoadFailed(d === null);
      setItems(d?.items ?? null);
    });
  }, [status, region, material, designType, vendor, retryKey]);

  const min = minPrice === "" ? null : Number(minPrice);
  const max = maxPrice === "" ? null : Number(maxPrice);

  const searched = (items ?? []).filter((item) => {
    if (min !== null && item.selling_price < min) return false;
    if (max !== null && item.selling_price > max) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const codeDigits = item.saree_code.replace(/\D/g, "");
    const queryDigits = q.replace(/\D/g, "");
    return (
      item.saree_code.toLowerCase().includes(q) ||
      (queryDigits.length > 0 && codeDigits.includes(queryDigits)) ||
      item.material.toLowerCase().includes(q) ||
      item.design_type.toLowerCase().includes(q) ||
      item.color.toLowerCase().includes(q)
    );
  });

  const displayedItems = [...searched].sort((a, b) => {
    switch (sortBy) {
      case "id_asc":
        return sareeIdNumber(a.saree_code) - sareeIdNumber(b.saree_code);
      case "id_desc":
        return sareeIdNumber(b.saree_code) - sareeIdNumber(a.saree_code);
      case "oldest":
        return a.date_received < b.date_received ? -1 : 1;
      case "newest":
      default:
        return a.date_received < b.date_received ? 1 : -1;
    }
  });

  function toggleSelected(item: Saree) {
    setSelectNote(null);
    if (!selected.has(item.saree_code) && selected.size >= MAX_SHARE) {
      setSelectNote(`WhatsApp allows up to ${MAX_SHARE} photos at a time.`);
      return;
    }
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(item.saree_code)) next.delete(item.saree_code);
      else next.set(item.saree_code, item);
      return next;
    });
  }

  function selectAllShown() {
    const next = new Map(selected);
    let capped = false;
    for (const item of displayedItems) {
      if (next.has(item.saree_code)) continue;
      if (next.size >= MAX_SHARE) {
        capped = true;
        break;
      }
      next.set(item.saree_code, item);
    }
    setSelected(next);
    setSelectNote(
      capped ? `Selected ${MAX_SHARE} -- WhatsApp allows up to ${MAX_SHARE} photos at a time.` : null
    );
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelected(new Map());
    setSelectNote(null);
  }

  const selectClass =
    "rounded-lg border border-gold/30 bg-white px-3 py-2 text-sm text-sage-dark";

  return (
    <div className={`flex flex-1 flex-col ${selectMode ? "pb-44" : "pb-24"}`}>
      <header className="flex items-center p-4 pb-2">
        <h1 className="font-serif text-2xl text-sage">Stock</h1>
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              selectMode
                ? "border-sage bg-sage text-cream"
                : "border-gold/30 bg-white text-sage-dark"
            }`}
          >
            {selectMode ? "Done" : "☑ Select"}
          </button>
          <Link
            href="/stock/purchases"
            className="rounded-full border border-gold/30 bg-white px-3 py-1.5 text-sm text-sage-dark"
          >
            🧾 Purchases
          </Link>
        </div>
      </header>

      {selectMode && (
        <div className="mx-4 mb-2 flex items-center justify-between rounded-xl bg-sage/10 px-3 py-2 text-sm text-sage-dark">
          <span>Tap sarees to pick them for WhatsApp</span>
          <button onClick={selectAllShown} className="font-medium text-sage underline">
            Select all shown
          </button>
        </div>
      )}

      <div className="px-4 pb-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by code, material, design, or color"
          className="w-full rounded-lg border border-gold/30 bg-white px-3 py-2 text-sm text-sage-dark"
        />
      </div>

      <div className="flex flex-wrap gap-2 px-4 pb-3">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
          <option value="">All statuses</option>
          <option value="In Stock">In Stock</option>
          <option value="Sold">Sold</option>
        </select>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className={selectClass}>
          <option value="">All regions</option>
          {(attributes.Region ?? []).map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <select value={material} onChange={(e) => setMaterial(e.target.value)} className={selectClass}>
          <option value="">All materials</option>
          {(attributes.Material ?? []).map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <select value={designType} onChange={(e) => setDesignType(e.target.value)} className={selectClass}>
          <option value="">All designs</option>
          {(attributes.Design ?? []).map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select value={vendor} onChange={(e) => setVendor(e.target.value)} className={selectClass}>
          <option value="">All vendors</option>
          {(attributes.Vendor ?? []).map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          className={selectClass}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="id_asc">ID: Low to High</option>
          <option value="id_desc">ID: High to Low</option>
        </select>
        <div className="flex items-center gap-1">
          <input
            type="number"
            inputMode="numeric"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="₹ Min"
            aria-label="Minimum price"
            className={`${selectClass} w-24`}
          />
          <span className="text-sage-dark/50">–</span>
          <input
            type="number"
            inputMode="numeric"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="₹ Max"
            aria-label="Maximum price"
            className={`${selectClass} w-24`}
          />
          {(minPrice || maxPrice) && (
            <button
              onClick={() => {
                setMinPrice("");
                setMaxPrice("");
              }}
              className="px-1 text-lg text-sage-dark/50"
              aria-label="Clear price range"
            >
              ×
            </button>
          )}
        </div>
      </div>
      {items !== null && !loadFailed && (
        <p className="px-4 pb-2 text-xs text-sage-dark/50">
          {displayedItems.length} saree{displayedItems.length === 1 ? "" : "s"}
        </p>
      )}

      <div className="flex-1 px-4">
        {loadFailed ? (
          <div className="flex flex-col items-center gap-3 p-8 text-center text-sage-dark/70">
            <p>Couldn&apos;t load your stock right now. Your data is safe in the Google Sheet.</p>
            <button
              onClick={() => {
                setLoadFailed(false);
                setRetryKey((k) => k + 1);
              }}
              className="rounded-full bg-sage px-4 py-2 text-sm text-cream"
            >
              Try again
            </button>
          </div>
        ) : items === null ? (
          <p className="p-8 text-center text-sage-dark/60">Loading...</p>
        ) : displayedItems.length === 0 ? (
          <p className="p-8 text-center text-sage-dark/60">No sarees match.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {displayedItems.map((item) => {
              const isSelected = selected.has(item.saree_code);
              return (
              <Link
                key={item.saree_code}
                href={`/stock/${item.saree_code}`}
                onClick={(e) => {
                  if (!selectMode) return;
                  e.preventDefault();
                  toggleSelected(item);
                }}
                className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${
                  isSelected ? "border-sage ring-2 ring-sage" : "border-gold/20"
                }`}
              >
                <div className="relative h-36 w-full bg-blush/30">
                  {item.photo_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photoProxySrc(item.photo_url, 400)}
                      loading="lazy"
                      decoding="async"
                      alt={item.saree_code}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span
                    className={`absolute right-1 top-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      item.status === "Sold" ? "bg-terracotta text-cream" : "bg-sage text-cream"
                    }`}
                  >
                    {item.status}
                  </span>
                  {selectMode && (
                    <span
                      className={`absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 text-sm font-bold ${
                        isSelected
                          ? "border-sage bg-sage text-cream"
                          : "border-white bg-black/20 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <p className="text-xs font-semibold text-sage-dark">{item.saree_code}</p>
                  <p className="truncate text-xs text-sage-dark/70">
                    {item.material} · {item.design_type}
                  </p>
                  <p className="text-sm font-medium text-terracotta">
                    ₹{item.selling_price}
                  </p>
                </div>
              </Link>
              );
            })}
          </div>
        )}
      </div>

      {selectMode ? (
        <div className="fixed bottom-20 left-0 right-0 z-20 px-4">
          {selectNote && (
            <p className="mb-2 rounded-lg bg-white/95 px-3 py-1 text-center text-xs text-terracotta shadow">
              {selectNote}
            </p>
          )}
          <div className="flex items-center gap-2 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-gold/30">
            <span className="flex-1 pl-2 text-sm text-sage-dark">{selected.size} selected</span>
            {selected.size > 0 && (
              <button
                onClick={() => setSelected(new Map())}
                className="rounded-xl px-3 py-2 text-sm text-sage-dark/70"
              >
                Clear
              </button>
            )}
            <button
              onClick={() => setSharing(true)}
              disabled={selected.size === 0}
              className="rounded-xl bg-[#25D366] px-4 py-2 font-medium text-white disabled:opacity-40"
            >
              Share on WhatsApp
            </button>
          </div>
        </div>
      ) : (
        <Link
          href="/stock/add"
          className="fixed bottom-24 right-4 flex h-14 w-14 items-center justify-center rounded-full bg-terracotta text-3xl leading-none text-cream shadow-lg"
          aria-label="Add Saree"
        >
          +
        </Link>
      )}

      {sharing && (
        <ShareSareesSheet
          sarees={[...selected.values()]}
          onClose={() => setSharing(false)}
          onShared={() => {
            setSharing(false);
            exitSelectMode();
          }}
        />
      )}
    </div>
  );
}
