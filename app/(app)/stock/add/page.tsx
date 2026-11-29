"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AttributeSelect } from "@/components/AttributeSelect";
import { ColorFields } from "@/components/ColorFields";
import type { AttributesByType, PurchaseDetail } from "@/lib/types";
import { compressImageFile } from "@/lib/clientImage";
import { loadCached, apiSend } from "@/lib/clientCache";

const MARKUP_KEY = "adisutra:markup";

/** Cost + markup%, rounded to the rupee. Empty if either is missing. */
function priceFromMarkup(cost: string, markupPct: string): string {
  const c = Number(cost);
  const m = Number(markupPct);
  if (!cost || !markupPct || !(c > 0) || !Number.isFinite(m)) return "";
  return String(Math.round(c * (1 + m / 100)));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function AddSareePage() {
  // useSearchParams needs a Suspense boundary (see Next docs: use-search-params).
  return (
    <Suspense>
      <AddSareeForm />
    </Suspense>
  );
}

function AddSareeForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Set when opened from a purchase ("+ Add Saree to this Purchase").
  const purchaseId = useSearchParams().get("purchase") ?? "";
  const [purchase, setPurchase] = useState<PurchaseDetail["purchase"] | null>(null);
  const prefilled = useRef(false);
  const [purchaseReload, setPurchaseReload] = useState(0);

  const [attributes, setAttributes] = useState<AttributesByType>({});
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [region, setRegion] = useState("");
  const [material, setMaterial] = useState("");
  const [designType, setDesignType] = useState("");
  const [vendor, setVendor] = useState("");
  const [color, setColor] = useState("");
  const [colorFamily, setColorFamily] = useState("");
  const [colorFamily2, setColorFamily2] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  // Markup % -> suggested selling price. Remembered between sarees and visits.
  const [markup, setMarkup] = useState(() => {
    try {
      return localStorage.getItem(MARKUP_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [dateReceived, setDateReceived] = useState(today());

  const [submitting, setSubmitting] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedCode, setSavedCode] = useState<string | null>(null);

  useEffect(() => {
    return loadCached<{ attributes: AttributesByType }>("/api/attributes", (d) =>
      setAttributes(d?.attributes ?? {})
    );
  }, []);

  useEffect(() => {
    if (!purchaseId) return;
    return loadCached<PurchaseDetail>(`/api/purchases/${purchaseId}`, (d) => {
      if (!d) return;
      setPurchase(d.purchase);
      // Fill vendor/region/date from the bill once -- never overwrite what
      // the user has since changed.
      if (!prefilled.current) {
        prefilled.current = true;
        setVendor(d.purchase.vendor);
        setRegion(d.purchase.region);
        setDateReceived(d.purchase.date);
      }
    });
  }, [purchaseId, purchaseReload]);

  async function addAttribute(attribute_type: string, value: string) {
    const res = await apiSend("/api/attributes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attribute_type, value }),
    });
    const data = await res.json();
    if (data.attributes) setAttributes(data.attributes);
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessingPhoto(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      setPhotoFile(compressed);
      setPhotoPreview(URL.createObjectURL(compressed));
    } catch {
      // Fall back to the original file -- the server will still try to
      // process it, this just skips the client-side HEIC/size safety net.
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    } finally {
      setProcessingPhoto(false);
    }
  }

  const canSubmit =
    photoFile &&
    !processingPhoto &&
    region &&
    material &&
    designType &&
    vendor &&
    color.trim() &&
    colorFamily &&
    costPrice &&
    sellingPrice &&
    dateReceived;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !photoFile) return;

    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("photo", photoFile);
      form.set("region", region);
      form.set("material", material);
      form.set("design_type", designType);
      form.set("vendor", vendor);
      form.set("color", color.trim());
      form.set("color_family", colorFamily);
      form.set("color_family_2", colorFamily2);
      form.set("cost_price", costPrice);
      form.set("selling_price", sellingPrice);
      form.set("date_received", dateReceived);
      if (purchaseId) form.set("purchase_id", purchaseId);

      const res = await apiSend("/api/inventory", { method: "POST", body: form });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to save saree");
      }
      const data = await res.json();
      setSavedCode(data.saree.saree_code);
      setPurchaseReload((k) => k + 1); // refresh the "x of n added" count
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  if (savedCode) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="text-5xl">🌸</div>
        <h1 className="font-serif text-2xl text-sage">Saved as {savedCode}</h1>
        {purchaseId && (
          <p className="-mt-3 text-sm text-sage-dark/70">Linked to purchase {purchaseId}</p>
        )}
        <div className="flex gap-3">
          <button
            onClick={() =>
              router.push(purchaseId ? `/stock/purchases/${purchaseId}` : "/stock")
            }
            className="rounded-xl bg-sage px-5 py-3 text-cream"
          >
            {purchaseId ? "Back to Purchase" : "Back to Stock"}
          </button>
          <button
            onClick={() => {
              setSavedCode(null);
              setPhotoFile(null);
              setPhotoPreview(null);
              setColor("");
              setColorFamily("");
              setColorFamily2("");
              setCostPrice("");
              setSellingPrice("");
              setDateReceived(purchase?.date ?? today());
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
            className="rounded-xl border-2 border-sage px-5 py-3 text-sage"
          >
            {purchaseId ? "Add Next Saree" : "Add Another"}
          </button>
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full rounded-xl border-2 border-gold/30 bg-white px-4 py-3 text-base text-sage-dark outline-none focus:border-sage";

  return (
    <div className="flex flex-1 flex-col pb-24">
      <header className="p-4 pb-2">
        <h1 className="font-serif text-2xl text-sage">Add Saree</h1>
      </header>

      {purchaseId && (
        <Link
          href={`/stock/purchases/${purchaseId}`}
          className="mx-4 mb-3 rounded-xl border border-sage/40 bg-sage/10 px-4 py-2 text-sm text-sage-dark"
        >
          Adding to <span className="font-semibold">{purchaseId}</span>
          {purchase && (
            <>
              {" "}· {purchase.vendor} · {purchase.sarees_added} of {purchase.saree_count} added
            </>
          )}
        </Link>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-4">
        <label className="flex flex-col items-center gap-2">
          <div className="flex h-48 w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-gold/50 bg-white">
            {processingPhoto ? (
              <span className="text-sage-dark/50">Processing photo...</span>
            ) : photoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoPreview} alt="Saree preview" className="h-full w-full object-cover" />
            ) : (
              <span className="text-sage-dark/50">📷 Tap to take a photo</span>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoChange}
            className="hidden"
          />
        </label>

        <AttributeSelect
          label="Region"
          options={attributes.Region ?? []}
          value={region}
          onChange={setRegion}
          onAddNew={(v) => addAttribute("Region", v)}
        />
        <AttributeSelect
          label="Material"
          options={attributes.Material ?? []}
          value={material}
          onChange={setMaterial}
          onAddNew={(v) => addAttribute("Material", v)}
        />
        <AttributeSelect
          label="Design"
          options={attributes.Design ?? []}
          value={designType}
          onChange={setDesignType}
          onAddNew={(v) => addAttribute("Design", v)}
        />
        <AttributeSelect
          label="Vendor"
          options={attributes.Vendor ?? []}
          value={vendor}
          onChange={setVendor}
          onAddNew={(v) => addAttribute("Vendor", v)}
        />

        <ColorFields
          shade={color}
          onShadeChange={setColor}
          family={colorFamily}
          onFamilyChange={setColorFamily}
          family2={colorFamily2}
          onFamily2Change={setColorFamily2}
          inputClass={inputClass}
        />

        <div className="flex gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <label className="text-sm font-medium text-sage-dark/80">Cost Price</label>
            <input
              type="number"
              inputMode="decimal"
              value={costPrice}
              onChange={(e) => {
                setCostPrice(e.target.value);
                const suggested = priceFromMarkup(e.target.value, markup);
                if (suggested) setSellingPrice(suggested);
              }}
              placeholder="₹"
              className={inputClass}
            />
          </div>
          <div className="flex w-28 flex-col gap-1">
            <label className="text-sm font-medium text-sage-dark/80">Markup %</label>
            <input
              type="number"
              inputMode="decimal"
              value={markup}
              onChange={(e) => {
                setMarkup(e.target.value);
                try {
                  localStorage.setItem(MARKUP_KEY, e.target.value);
                } catch {
                  // ignore
                }
                const suggested = priceFromMarkup(costPrice, e.target.value);
                if (suggested) setSellingPrice(suggested);
              }}
              placeholder="e.g. 20"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-sage-dark/80">Selling Price</label>
          <input
            type="number"
            inputMode="decimal"
            value={sellingPrice}
            onChange={(e) => setSellingPrice(e.target.value)}
            placeholder="₹"
            className={inputClass}
          />
          {Number(costPrice) > 0 && Number(sellingPrice) > 0 && (
            <p className="text-xs text-sage-dark/60">
              {priceFromMarkup(costPrice, markup) === sellingPrice
                ? `Cost + ${markup}% markup -- edit if you want a rounder price`
                : `Actual markup: ${(((Number(sellingPrice) - Number(costPrice)) / Number(costPrice)) * 100).toFixed(1)}% · profit ₹${Number(sellingPrice) - Number(costPrice)}`}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-sage-dark/80">Date Received</label>
          <input
            type="date"
            value={dateReceived}
            onChange={(e) => setDateReceived(e.target.value)}
            className={inputClass}
          />
        </div>

        {error && <p className="text-center text-terracotta">{error}</p>}

        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="w-full rounded-2xl bg-sage py-4 text-lg font-medium text-cream shadow-sm disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Save Saree"}
        </button>
      </form>
    </div>
  );
}
