"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PurchaseSummary } from "@/lib/types";
import { loadCached } from "@/lib/clientCache";
import { PurchaseProgress } from "@/components/PurchaseProgress";

export default function PurchasesPage() {
  const router = useRouter();
  const [purchases, setPurchases] = useState<PurchaseSummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    return loadCached<{ purchases: PurchaseSummary[] }>("/api/purchases", (d) => {
      setLoadFailed(d === null);
      setPurchases(d?.purchases ?? null);
    });
  }, []);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <header className="flex items-center gap-3 p-4 pb-2">
        <button onClick={() => router.push("/stock")} className="text-2xl text-sage-dark/70">
          ←
        </button>
        <h1 className="font-serif text-2xl text-sage">Purchases</h1>
      </header>
      <p className="px-4 pb-3 text-sm text-sage-dark/60">
        Vendor bills, with the sarees that came on each one.
      </p>

      <div className="flex flex-col gap-3 px-4">
        {loadFailed ? (
          <p className="p-8 text-center text-sage-dark/70">
            Couldn&apos;t load purchases right now. Your data is safe -- try again in a moment.
          </p>
        ) : purchases === null ? (
          <p className="p-8 text-center text-sage-dark/60">Loading...</p>
        ) : purchases.length === 0 ? (
          <p className="rounded-2xl border border-gold/20 bg-white p-6 text-center text-sage-dark/60">
            No purchases yet. Tap + to add your first vendor bill.
          </p>
        ) : (
          purchases.map((p) => (
            <Link
              key={p.purchase_id}
              href={`/stock/purchases/${p.purchase_id}`}
              className="rounded-2xl border border-gold/20 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sage-dark">{p.vendor}</p>
                  <p className="text-xs text-sage-dark/60">
                    {p.purchase_id} · {p.date}
                    {p.vendor_bill_no ? ` · their bill #${p.vendor_bill_no}` : ""}
                  </p>
                </div>
                <p className="font-semibold text-terracotta">₹{p.bill_total}</p>
              </div>
              <PurchaseProgress purchase={p} compact />
            </Link>
          ))
        )}
      </div>

      <Link
        href="/stock/purchases/new"
        className="fixed bottom-24 right-4 flex h-14 w-14 items-center justify-center rounded-full bg-terracotta text-3xl leading-none text-cream shadow-lg"
        aria-label="New Purchase"
      >
        +
      </Link>
    </div>
  );
}
