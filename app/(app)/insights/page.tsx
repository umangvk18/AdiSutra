"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { INSIGHT_DIMENSIONS, type InsightDimension, type InsightsReport } from "@/lib/types";
import { loadCached } from "@/lib/clientCache";
import { PERIODS, periodRange, ymd, rupees, rupeesCompact, type PeriodKey } from "@/lib/periods";
import { photoProxySrc } from "@/lib/photoUrl";
import { ColumnChart } from "@/components/ColumnChart";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthShort = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1];
const monthLong = (m: string) => `${monthShort(m)} ${m.slice(0, 4)}`;
const fmtDate = (d: string) => (d ? `${Number(d.slice(8, 10))} ${monthShort(d)} ${d.slice(0, 4)}` : "");

const DIM_LABEL: Record<InsightDimension, string> = {
  region: "Region",
  color: "Color",
  material: "Material",
  design: "Design",
  vendor: "Vendor",
  price: "Price",
};

function Tile({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-gold/20 bg-white p-3">
      <p className="text-xs text-sage-dark/60">{label}</p>
      <p className="text-lg font-semibold text-sage-dark">{value}</p>
      {sub && <p className="text-xs text-sage-dark/50">{sub}</p>}
    </div>
  );
}

function Delta({ cur, prev }: { cur: number; prev: number | null }) {
  if (prev === null) return null;
  if (prev === 0) return <span className="text-sage-dark/50">no sales in the previous period</span>;
  const change = Math.round(((cur - prev) / prev) * 100);
  const up = change >= 0;
  return (
    <span className={up ? "text-sage" : "text-terracotta"}>
      {up ? "▲" : "▼"} {Math.abs(change)}% <span className="text-sage-dark/50">vs previous period ({rupees(prev)})</span>
    </span>
  );
}

export default function InsightsPage() {
  const [period, setPeriod] = useState<PeriodKey>("fy");
  const [customFrom, setCustomFrom] = useState(() => periodRange("month").from);
  const [customTo, setCustomTo] = useState(() => ymd(new Date()));
  const [dim, setDim] = useState<InsightDimension>("color");
  const [report, setReport] = useState<InsightsReport | null | undefined>(undefined);

  const range = period === "custom" ? { from: customFrom, to: customTo } : periodRange(period);
  const validRange = range.from && range.to && range.from <= range.to;

  useEffect(() => {
    if (!validRange) return;
    return loadCached<InsightsReport>(`/api/insights?from=${range.from}&to=${range.to}`, setReport);
  }, [range.from, range.to, validRange]);

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1.5 text-sm ${
      active ? "border-sage bg-sage text-cream" : "border-gold/30 bg-white text-sage-dark"
    }`;

  return (
    <div className="flex flex-1 flex-col gap-4 pb-24">
      <header className="p-4 pb-0">
        <h1 className="font-serif text-2xl text-sage">Insights</h1>
      </header>

      {/* Filters: one row above everything they control. */}
      <div className="-mt-1 flex gap-2 overflow-x-auto px-4 pb-1">
        {PERIODS.map((p) => (
          <button key={p.key} onClick={() => setPeriod(p.key)} className={chip(period === p.key)}>
            {p.label}
          </button>
        ))}
      </div>
      {period === "custom" && (
        <div className="-mt-2 flex items-center gap-2 px-4">
          <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="flex-1 rounded-lg border border-gold/30 bg-white px-2 py-2 text-sm" />
          <span className="text-sage-dark/50">to</span>
          <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="flex-1 rounded-lg border border-gold/30 bg-white px-2 py-2 text-sm" />
        </div>
      )}

      {!validRange ? (
        <p className="p-6 text-center text-sage-dark/60">Pick a start date before the end date.</p>
      ) : report === undefined ? (
        <p className="p-8 text-center text-sage-dark/60">Loading...</p>
      ) : report === null ? (
        <p className="p-8 text-center text-sage-dark/70">Couldn&apos;t load insights right now.</p>
      ) : (
        <div className="flex flex-col gap-4 px-4">
          {/* A. Headline */}
          <section className="rounded-2xl border border-gold/20 bg-white p-4">
            <p className="text-xs text-sage-dark/60">Net sales</p>
            <p className="text-5xl font-semibold tracking-tight text-sage-dark">{rupees(report.headline.netSales)}</p>
            <p className="mt-1 text-xs">
              <Delta cur={report.headline.netSales} prev={report.headline.prevNetSales} />
            </p>
          </section>
          <section className="grid grid-cols-2 gap-3">
            <Tile
              label="Gross margin"
              value={report.headline.grossMarginPct === null ? "–" : `${report.headline.grossMarginPct}%`}
              sub="after cost of sarees"
            />
            <Tile
              label="Sarees sold"
              value={String(report.headline.sareesSold)}
              sub={report.pastMonthsInPeriod.length ? "app bills only (monthly totals have no count)" : undefined}
            />
            <Tile
              label="Avg. selling price"
              value={report.headline.avgSalePrice === null ? "–" : rupees(report.headline.avgSalePrice)}
              sub={report.headline.discountPct !== null ? `discount ${report.headline.discountPct}% on average` : undefined}
            />
            <Tile label="Pending dues" value={rupees(report.headline.pendingDues)} sub="all bills, today" />
            <Tile
              label="Stock in hand"
              value={`${report.headline.stockCount} sarees`}
              sub={`${rupees(report.headline.stockValueCost)} at cost`}
            />
            <Tile
              label="Stock at selling price"
              value={rupees(report.headline.stockValueRetail)}
              sub={`potential profit ${rupees(report.headline.stockValueRetail - report.headline.stockValueCost)}`}
            />
          </section>

          {/* B. Trends */}
          <ColumnChart
            title="Sales by month"
            format={rupeesCompact}
            columns={report.monthly.map((m) => ({
              key: m.month,
              label: monthShort(m.month),
              value: m.netSales,
              detail: `${monthLong(m.month)}: ${rupees(m.netSales)}${m.sareesSold !== null ? ` · ${m.sareesSold} sarees` : ""}${m.avgSale !== null ? ` · avg ${rupees(m.avgSale)}` : ""}`,
            }))}
            footnote={
              report.monthly.some((m) => m.fromMonthlyTotals)
                ? `${report.monthly.filter((m) => m.fromMonthlyTotals).map((m) => monthShort(m.month)).join(", ")} include sales entered as monthly totals.`
                : undefined
            }
          />
          {report.monthly.some((m) => m.sareesSold !== null && m.sareesSold > 0) && (
            <ColumnChart
              title="Sarees sold by month"
              format={(n) => String(n)}
              columns={report.monthly
                .filter((m) => m.sareesSold !== null)
                .map((m) => ({
                  key: m.month,
                  label: monthShort(m.month),
                  value: m.sareesSold ?? 0,
                  detail: `${monthLong(m.month)}: ${m.sareesSold} sarees${m.discountPct !== null ? ` · ${m.discountPct}% discount` : ""}`,
                }))}
              footnote="Only months where every sale was billed in the app."
            />
          )}

          {/* C + D. What sells */}
          <section className="rounded-2xl border border-gold/20 bg-white p-4">
            <h2 className="text-sm font-medium text-sage-dark/80">What sells</h2>
            <p className="mb-3 text-xs text-sage-dark/50">
              From sarees on app bills{report.detailSince ? ` since ${fmtDate(report.detailSince)}` : ""}. Sell-through
              = how much of everything you&apos;ve stocked in a group has sold (all time).
            </p>
            <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
              {INSIGHT_DIMENSIONS.map((d) => (
                <button key={d} onClick={() => setDim(d)} className={chip(dim === d)}>
                  {DIM_LABEL[d]}
                </button>
              ))}
            </div>
            {(() => {
              const groups = report.breakdowns[dim];
              const maxSold = Math.max(...groups.map((g) => g.sold), 1);
              if (groups.length === 0) return <p className="py-4 text-center text-sm text-sage-dark/60">No data yet.</p>;
              return (
                <div className="flex flex-col">
                  {groups.map((g) => (
                    <div key={g.key} className="border-b border-gold/10 py-2.5 last:border-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-sage-dark">{g.key}</span>
                        <span className="text-sm text-sage-dark">
                          {g.sold} sold <span className="text-xs text-sage-dark/50">· {g.inStock} in stock</span>
                        </span>
                      </div>
                      <div className="my-1.5 h-2.5 w-full">
                        {g.sold > 0 && (
                          <div className="h-full rounded-r bg-sage" style={{ width: `${(g.sold / maxSold) * 100}%` }} />
                        )}
                      </div>
                      <p className="text-xs text-sage-dark/60">
                        {g.sellThroughPct !== null ? `sell-through ${g.sellThroughPct}%` : "–"}
                        {g.marginPct !== null && ` · margin ${g.marginPct}%`}
                        {g.avgDaysToSell !== null && ` · sells in ~${g.avgDaysToSell} days`}
                        {` · ${g.salesSharePct}% of sales vs ${g.stockSharePct}% of stock`}
                      </p>
                    </div>
                  ))}
                </div>
              );
            })()}
            {dim === "color" && report.combos.length > 0 && (
              <div className="mt-3 rounded-xl bg-cream p-3">
                <p className="mb-1 text-xs font-medium text-sage-dark/70">Color combinations (main + second color)</p>
                {report.combos.map((c) => (
                  <div key={c.key} className="flex justify-between py-0.5 text-sm text-sage-dark">
                    <span>{c.key}</span>
                    <span className="text-sage-dark/70">
                      {c.sold} sold · {c.inStock} in stock
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* E. Stock health */}
          <section className="rounded-2xl border border-gold/20 bg-white p-4">
            <h2 className="text-sm font-medium text-sage-dark/80">Stock age</h2>
            <p className="mb-3 text-xs text-sage-dark/50">How long your unsold sarees have been with you, and the money in each.</p>
            {(() => {
              const max = Math.max(...report.stockAge.map((a) => a.count), 1);
              return report.stockAge.map((a) => (
                <div key={a.label} className="py-1.5">
                  <div className="flex justify-between text-sm text-sage-dark">
                    <span>{a.label}</span>
                    <span>
                      {a.count} sarees <span className="text-xs text-sage-dark/50">· {rupees(a.value)} at cost</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 w-full">
                    {a.count > 0 && <div className="h-full rounded-r bg-sage" style={{ width: `${(a.count / max) * 100}%` }} />}
                  </div>
                </div>
              ));
            })()}
          </section>

          {report.slowMovers.length > 0 && (
            <section className="rounded-2xl border border-gold/20 bg-white p-4">
              <h2 className="text-sm font-medium text-sage-dark/80">Slowest-moving sarees</h2>
              <p className="mb-3 text-xs text-sage-dark/50">In stock the longest -- worth a discount, a reshoot, or a push on WhatsApp.</p>
              <div className="flex flex-col gap-2">
                {report.slowMovers.map((s) => (
                  <Link key={s.saree_code} href={`/stock/${s.saree_code}`} className="flex items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-blush/30">
                      {s.photo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photoProxySrc(s.photo_url, 200)} loading="lazy" decoding="async" alt={s.saree_code} className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-sage-dark">{s.saree_code}</p>
                      <p className="truncate text-xs text-sage-dark/60">
                        {[s.color_family, s.material].filter(Boolean).join(" · ")} · {rupees(s.selling_price)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium text-terracotta">{s.days} days</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
