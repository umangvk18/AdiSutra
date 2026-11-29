"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AttributeSelect } from "@/components/AttributeSelect";
import type { AttributesByType } from "@/lib/types";
import { compressImageFile } from "@/lib/clientImage";
import { loadCached, apiSend } from "@/lib/clientCache";

function today() {
  return new Date().toISOString().slice(0, 10);
}

// Vercel rejects request bodies over ~4.5MB; leave headroom.
const MAX_FILE_BYTES = 4 * 1024 * 1024;

export default function NewPurchasePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [attributes, setAttributes] = useState<AttributesByType>({});
  const [billFile, setBillFile] = useState<File | null>(null);
  const [billPreview, setBillPreview] = useState<string | null>(null);
  const [processingFile, setProcessingFile] = useState(false);

  const [vendor, setVendor] = useState("");
  const [region, setRegion] = useState("");
  const [date, setDate] = useState(today());
  const [vendorBillNo, setVendorBillNo] = useState("");
  const [billTotal, setBillTotal] = useState("");
  const [sareeCount, setSareeCount] = useState("");
  const [extraCharges, setExtraCharges] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return loadCached<{ attributes: AttributesByType }>("/api/attributes", (d) =>
      setAttributes(d?.attributes ?? {})
    );
  }, []);

  async function addAttribute(attribute_type: string, value: string) {
    const res = await apiSend("/api/attributes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attribute_type, value }),
    });
    const data = await res.json();
    if (data.attributes) setAttributes(data.attributes);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (file.type === "application/pdf") {
      if (file.size > MAX_FILE_BYTES) {
        setError("That PDF is too large (over 4 MB). Take a photo of the bill instead.");
        return;
      }
      setBillFile(file);
      setBillPreview(null);
      return;
    }

    setProcessingFile(true);
    try {
      // Larger than saree photos so the bill's small print stays readable.
      const compressed = await compressImageFile(file, 2200, 0.85);
      setBillFile(compressed);
      setBillPreview(URL.createObjectURL(compressed));
    } catch {
      setError("Couldn't read that photo -- please try again.");
    } finally {
      setProcessingFile(false);
    }
  }

  const canSubmit =
    !processingFile &&
    vendor &&
    region &&
    date &&
    Number(billTotal) > 0 &&
    Number.isInteger(Number(sareeCount)) &&
    Number(sareeCount) > 0 &&
    Number(extraCharges || 0) >= 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      if (billFile) form.set("bill_file", billFile);
      form.set("vendor", vendor);
      form.set("region", region);
      form.set("date", date);
      form.set("vendor_bill_no", vendorBillNo.trim());
      form.set("bill_total", billTotal);
      form.set("saree_count", sareeCount);
      form.set("extra_charges", extraCharges || "0");
      form.set("notes", notes.trim());

      const res = await apiSend("/api/purchases", { method: "POST", body: form });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to save purchase");
      }
      const data = await res.json();
      router.replace(`/stock/purchases/${data.purchase.purchase_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border-2 border-gold/30 bg-white px-4 py-3 text-base text-sage-dark outline-none focus:border-sage";
  const labelClass = "text-sm font-medium text-sage-dark/80";

  return (
    <div className="flex flex-1 flex-col pb-24">
      <header className="flex items-center gap-3 p-4 pb-2">
        <button onClick={() => router.back()} className="text-2xl text-sage-dark/70">
          ←
        </button>
        <h1 className="font-serif text-2xl text-sage">New Purchase</h1>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-4">
        <label className="flex flex-col items-center gap-2">
          <div className="flex h-48 w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-gold/50 bg-white">
            {processingFile ? (
              <span className="text-sage-dark/50">Processing...</span>
            ) : billPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={billPreview} alt="Bill preview" className="h-full w-full object-contain" />
            ) : billFile ? (
              <span className="px-4 text-center text-sage-dark">📄 {billFile.name}</span>
            ) : (
              <span className="px-4 text-center text-sage-dark/50">
                🧾 Tap to add the bill
                <br />
                <span className="text-xs">photo or PDF (optional, but recommended)</span>
              </span>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        <AttributeSelect
          label="Vendor"
          options={attributes.Vendor ?? []}
          value={vendor}
          onChange={setVendor}
          onAddNew={(v) => addAttribute("Vendor", v)}
        />
        <AttributeSelect
          label="Region"
          options={attributes.Region ?? []}
          value={region}
          onChange={setRegion}
          onAddNew={(v) => addAttribute("Region", v)}
        />

        <div className="flex gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <label className={labelClass}>Bill Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <label className={labelClass}>Their Bill No.</label>
            <input
              value={vendorBillNo}
              onChange={(e) => setVendorBillNo(e.target.value)}
              placeholder="optional"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <label className={labelClass}>Bill Total</label>
            <input
              type="number"
              inputMode="decimal"
              value={billTotal}
              onChange={(e) => setBillTotal(e.target.value)}
              placeholder="₹"
              className={inputClass}
            />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <label className={labelClass}>No. of Sarees</label>
            <input
              type="number"
              inputMode="numeric"
              value={sareeCount}
              onChange={(e) => setSareeCount(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Extra Charges on the Bill</label>
          <input
            type="number"
            inputMode="decimal"
            value={extraCharges}
            onChange={(e) => setExtraCharges(e.target.value)}
            placeholder="₹ GST, transport, packing... (optional)"
            className={inputClass}
          />
          <p className="text-xs text-sage-dark/50">
            The part of the total that isn&apos;t any one saree&apos;s price.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="optional"
            className={inputClass}
          />
        </div>

        {error && <p className="text-center text-terracotta">{error}</p>}

        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="w-full rounded-2xl bg-sage py-4 text-lg font-medium text-cream shadow-sm disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Save Purchase"}
        </button>
      </form>
    </div>
  );
}
