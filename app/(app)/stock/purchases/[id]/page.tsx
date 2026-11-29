"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { PurchaseDetail } from "@/lib/types";
import { photoProxySrc } from "@/lib/photoUrl";
import { loadCached } from "@/lib/clientCache";
import { PurchaseProgress } from "@/components/PurchaseProgress";
import { LinkSareesSheet } from "@/components/LinkSareesSheet";

export default function PurchaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<PurchaseDetail | null | undefined>(undefined);
  const [linking, setLinking] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    return loadCached<PurchaseDetail>(`/api/purchases/${id}`, setDetail);
  }, [id, reloadKey]);

  if (detail === undefined) {
    return <p className="p-8 text-center text-sage-dark/60">Loading...</p>;
  }
  if (detail === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sage-dark/70">Purchase not found.</p>
        <button onClick={() => router.push("/stock/purchases")} className="text-sage underline">
          Back to Purchases
        </button>
      </div>
    );
  }

  const { purchase, sarees } = detail;
  const row = (label: string, value: string) => (
    <div className="flex justify-between border-b border-gold/15 py-2 text-sm">
      <span className="text-sage-dark/60">{label}</span>
      <span className="font-medium text-sage-dark">{value || "-"}</span>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col pb-24">
      <header className="flex items-center gap-3 p-4 pb-2">
        <button onClick={() => router.push("/stock/purchases")} className="text-2xl text-sage-dark/70">
          ←
        </button>
        <h1 className="font-serif text-2xl text-sage">{purchase.purchase_id}</h1>
      </header>

      <div className="flex flex-col gap-4 px-4">
        <div className="rounded-2xl border border-gold/20 bg-white p-4">
          {row("Vendor", purchase.vendor)}
          {row("Region", purchase.region)}
          {row("Bill Date", purchase.date)}
          {row("Their Bill No.", purchase.vendor_bill_no)}
          {row("Bill Total", `₹${purchase.bill_total}`)}
          {row("Extra Charges", purchase.extra_charges ? `₹${purchase.extra_charges}` : "")}
          {purchase.notes && row("Notes", purchase.notes)}
          {purchase.bill_file_url ? (
            <a
              href={photoProxySrc(purchase.bill_file_url)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 block rounded-xl border-2 border-sage py-2 text-center font-medium text-sage"
            >
              🧾 View Bill
            </a>
          ) : (
            <p className="mt-3 text-center text-xs text-sage-dark/40">No bill photo attached</p>
          )}
        </div>

        <div className="rounded-2xl border border-gold/20 bg-white p-4">
          <PurchaseProgress purchase={purchase} />
        </div>

        <Link
          href={`/stock/add?purchase=${purchase.purchase_id}`}
          className="block rounded-2xl bg-terracotta py-3 text-center font-medium text-cream"
        >
          + Add Saree to this Purchase
        </Link>
        <button
          onClick={() => setLinking(true)}
          className="-mt-2 rounded-2xl border-2 border-sage py-3 text-center font-medium text-sage"
        >
          🔗 Link Sarees I Already Added
        </button>

        {sarees.length > 0 && (
          <div>
            <h2 className="mb-2 text-sm font-medium text-sage-dark/80">
              Sarees on this bill ({sarees.length})
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {sarees.map((s) => (
                <Link
                  key={s.saree_code}
                  href={`/stock/${s.saree_code}`}
                  className="overflow-hidden rounded-xl border border-gold/20 bg-white"
                >
                  <div className="h-24 w-full bg-blush/30">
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
                  </div>
                  <div className="p-1.5">
                    <p className="text-[11px] font-semibold text-sage-dark">{s.saree_code}</p>
                    <p className="text-[11px] text-sage-dark/60">₹{s.cost_price}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {linking && (
        <LinkSareesSheet
          purchase={purchase}
          onClose={() => setLinking(false)}
          onLinked={() => {
            setLinking(false);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
