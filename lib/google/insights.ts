import "server-only";
import { readSheet } from "./sheets";
import { SHEET } from "./config";
import { listBills } from "./bills";
import { listInventory } from "./inventory";
import { listPastSales } from "./pastSales";
import { materialFamily } from "../families";
import {
  INSIGHT_DIMENSIONS,
  type InsightDimension,
  type InsightGroup,
  type InsightsReport,
  type MonthTrend,
  type Saree,
} from "../types";

const DAY = 86_400_000;
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
const isoDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Moves a YYYY-MM-DD date by n months, clamping the day to the month's end. */
function shiftMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

// Price bands by list (selling) price.
const PRICE_BANDS: [number, string][] = [
  [3000, "Under ₹3k"],
  [6000, "₹3k–6k"],
  [10000, "₹6k–10k"],
  [15000, "₹10k–15k"],
  [Infinity, "₹15k+"],
];
const PRICE_ORDER = PRICE_BANDS.map(([, label]) => label);
const priceBand = (price: number) => PRICE_BANDS.find(([max]) => price < max)![1];

function groupKey(s: Saree, dim: InsightDimension): string {
  switch (dim) {
    case "region":
      return s.region || "Not set";
    case "color":
      return s.color_family || "Not set";
    case "material":
      return materialFamily(s.material) || "Not set";
    case "design":
      return s.design_type || "Not set";
    case "vendor":
      return s.vendor || "Not set";
    case "price":
      return priceBand(s.selling_price);
  }
}

type SoldItem = { saree: Saree; price: number; billDate: string };

/**
 * Dashboard analytics for bills dated from..to (inclusive, YYYY-MM-DD).
 *
 * Money totals (sales, margin, monthly trend) include the Past Sales monthly
 * totals for months before the app. The "what sells" breakdowns can only use
 * sarees on actual bills, so they cover app bills only -- `detailSince` says
 * from when. Sell-through is all-time (sold / (sold + still in stock)).
 */
export async function getInsights(from: string, to: string, today: string): Promise<InsightsReport> {
  const [bills, itemRows, inventory, pastSales] = await Promise.all([
    listBills(),
    readSheet(SHEET.BillItems),
    listInventory(),
    listPastSales(),
  ]);

  const sareeByCode = new Map(inventory.map((s) => [s.saree_code, s]));
  const billByNumber = new Map(bills.map((b) => [b.bill_number, b]));
  const allSold: SoldItem[] = [];
  for (const r of itemRows) {
    if ((r.item_status || "Sold") !== "Sold") continue;
    const bill = billByNumber.get(r.bill_number);
    const saree = sareeByCode.get(r.saree_code);
    if (!bill || !saree) continue;
    allSold.push({ saree, price: Number(r.price_at_sale) || 0, billDate: bill.date });
  }
  const periodSold = allSold.filter((i) => inRange(i.billDate, from, to));
  const inStock = inventory.filter((s) => s.status === "In Stock");

  // ---- Money totals (bills + monthly totals) ----
  const salesBetween = (a: string, b: string) => {
    const pb = bills.filter((x) => inRange(x.date, a, b));
    const past = pastSales.filter((p) => inRange(`${p.month}-01`, a, b));
    return {
      net: pb.reduce((s, x) => s + x.total_amount, 0) + past.reduce((s, p) => s + p.net_sales, 0),
      gross: pb.reduce((s, x) => s + x.subtotal, 0),
      discount: pb.reduce((s, x) => s + x.discount, 0),
      past,
    };
  };
  const cur = salesBetween(from, to);
  const pastCost = cur.past.reduce((s, p) => s + p.cost_of_sarees, 0);
  const pastSarees = cur.past.reduce((s, p) => s + p.sarees_sold, 0);
  const appRevenue = periodSold.reduce((s, i) => s + i.price, 0);
  const appCost = periodSold.reduce((s, i) => s + i.saree.cost_price, 0);

  let prevNetSales: number | null = null;
  if (from > "2001-01-01") {
    let prevFrom: string;
    let prevTo: string;
    if (from.endsWith("-01")) {
      // Month-aligned period (This Month, 3 Months, This FY...): compare with
      // the same dates N months earlier, so whole-month totals (Past Sales)
      // line up -- Nov 1-30 vs Oct 1-30, not vs Oct 2-31.
      const [fy, fm] = from.split("-").map(Number);
      const [ty, tm] = to.split("-").map(Number);
      const months = (ty - fy) * 12 + (tm - fm) + 1;
      prevFrom = shiftMonths(from, -months);
      prevTo = shiftMonths(to, -months);
    } else {
      const len = daysBetween(from, to) + 1;
      prevTo = ymd(Date.parse(from) - DAY);
      prevFrom = ymd(Date.parse(from) - len * DAY);
    }
    prevNetSales = salesBetween(prevFrom, prevTo).net;
  }

  // ---- Monthly trend: first month with any data -> current month ----
  const firstMonth = [
    ...pastSales.map((p) => p.month),
    ...bills.map((b) => b.date.slice(0, 7)),
  ].sort()[0];
  const monthly: MonthTrend[] = [];
  if (firstMonth) {
    let [y, m] = firstMonth.split("-").map(Number);
    const [ey, em] = today.slice(0, 7).split("-").map(Number);
    while (y < ey || (y === ey && m <= em)) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      const mBills = bills.filter((b) => b.date.startsWith(key));
      const mItems = allSold.filter((i) => i.billDate.startsWith(key));
      const mPast = pastSales.filter((p) => p.month === key);
      const pastNet = mPast.reduce((s, p) => s + p.net_sales, 0);
      const pastCount = mPast.reduce((s, p) => s + p.sarees_sold, 0);
      const billNet = mBills.reduce((s, b) => s + b.total_amount, 0);
      const billGross = mBills.reduce((s, b) => s + b.subtotal, 0);
      const billDisc = mBills.reduce((s, b) => s + b.discount, 0);
      // Sarees sold is only known if every source for the month has a count.
      const countKnown = mPast.every((p) => p.sarees_sold > 0);
      monthly.push({
        month: key,
        netSales: billNet + pastNet,
        sareesSold: countKnown ? mItems.length + pastCount : null,
        avgSale: mItems.length ? Math.round(mItems.reduce((s, i) => s + i.price, 0) / mItems.length) : null,
        discountPct: billGross > 0 ? pct(billDisc, billGross) : null,
        fromMonthlyTotals: mPast.length > 0,
      });
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
  }

  // ---- What sells ----
  const breakdowns = {} as Record<InsightDimension, InsightGroup[]>;
  for (const dim of INSIGHT_DIMENSIONS) {
    const groups = new Map<
      string,
      { sold: number; revenue: number; cost: number; days: number[]; inStock: number; soldAll: number }
    >();
    const g = (k: string) => {
      if (!groups.has(k)) groups.set(k, { sold: 0, revenue: 0, cost: 0, days: [], inStock: 0, soldAll: 0 });
      return groups.get(k)!;
    };
    for (const i of periodSold) {
      const x = g(groupKey(i.saree, dim));
      x.sold++;
      x.revenue += i.price;
      x.cost += i.saree.cost_price;
      if (isoDate(i.saree.date_received) && isoDate(i.billDate)) {
        const d = daysBetween(i.saree.date_received, i.billDate);
        if (d >= 0) x.days.push(d);
      }
    }
    for (const i of allSold) g(groupKey(i.saree, dim)).soldAll++;
    for (const s of inStock) g(groupKey(s, dim)).inStock++;

    const list: InsightGroup[] = [...groups.entries()].map(([key, x]) => ({
      key,
      sold: x.sold,
      revenue: x.revenue,
      marginPct: x.revenue > 0 ? pct(x.revenue - x.cost, x.revenue) : null,
      avgDaysToSell: x.days.length ? Math.round(x.days.reduce((a, b) => a + b, 0) / x.days.length) : null,
      inStock: x.inStock,
      sellThroughPct: pct(x.soldAll, x.soldAll + x.inStock),
      salesSharePct: pct(x.sold, periodSold.length) ?? 0,
      stockSharePct: pct(x.inStock, inStock.length) ?? 0,
    }));
    if (dim === "price") {
      list.sort((a, b) => PRICE_ORDER.indexOf(a.key) - PRICE_ORDER.indexOf(b.key));
    } else {
      list.sort((a, b) => b.sold - a.sold || b.inStock - a.inStock || a.key.localeCompare(b.key));
    }
    breakdowns[dim] = list;
  }

  // ---- Color combinations (main + second color) ----
  const comboKey = (s: Saree) =>
    s.color_family_2 ? `${s.color_family || "?"} + ${s.color_family_2}` : null;
  const combos = new Map<string, { sold: number; inStock: number }>();
  for (const i of periodSold) {
    const k = comboKey(i.saree);
    if (k) combos.set(k, { ...(combos.get(k) ?? { sold: 0, inStock: 0 }), sold: (combos.get(k)?.sold ?? 0) + 1 });
  }
  for (const s of inStock) {
    const k = comboKey(s);
    if (k) combos.set(k, { sold: combos.get(k)?.sold ?? 0, inStock: (combos.get(k)?.inStock ?? 0) + 1 });
  }

  // ---- Stock health ----
  const AGE: [number, string][] = [
    [30, "0–30 days"],
    [90, "31–90 days"],
    [180, "91–180 days"],
    [Infinity, "180+ days"],
  ];
  const stockAge = AGE.map(([, label]) => ({ label, count: 0, value: 0 }));
  const aged = inStock
    .filter((s) => isoDate(s.date_received))
    .map((s) => ({ s, days: Math.max(0, daysBetween(s.date_received, today)) }));
  for (const { s, days } of aged) {
    const idx = AGE.findIndex(([max]) => days <= max);
    stockAge[idx].count++;
    stockAge[idx].value += s.cost_price;
  }
  const slowMovers = aged
    .sort((a, b) => b.days - a.days)
    .slice(0, 10)
    .map(({ s, days }) => ({
      saree_code: s.saree_code,
      photo_url: s.photo_url,
      days,
      selling_price: s.selling_price,
      color_family: s.color_family,
      material: s.material,
    }));

  const firstBill = bills.map((b) => b.date).filter(isoDate).sort()[0] ?? "";

  return {
    from,
    to,
    headline: {
      netSales: cur.net,
      prevNetSales,
      sareesSold: periodSold.length + pastSarees,
      avgSalePrice: periodSold.length ? Math.round(appRevenue / periodSold.length) : null,
      grossMarginPct: pct(cur.net - appCost - pastCost, cur.net),
      discountPct: pct(cur.discount, cur.gross),
      stockCount: inStock.length,
      stockValueCost: inStock.reduce((s, x) => s + x.cost_price, 0),
      stockValueRetail: inStock.reduce((s, x) => s + x.selling_price, 0),
      pendingDues: bills.reduce((s, b) => s + b.amount_due, 0),
    },
    monthly,
    breakdowns,
    combos: [...combos.entries()]
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.sold - a.sold || b.inStock - a.inStock),
    stockAge,
    slowMovers,
    detailSince: firstBill,
    pastMonthsInPeriod: cur.past.map((p) => p.month),
  };
}
