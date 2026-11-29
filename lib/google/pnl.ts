import "server-only";
import { readSheet } from "./sheets";
import { SHEET } from "./config";
import { listBills } from "./bills";
import { listInventory } from "./inventory";
import { listExpenses } from "./expenses";
import { listPurchases } from "./purchases";
import { listPastSales } from "./pastSales";
import { EXPENSE_CATEGORIES, type PnlLine, type PnlReport } from "../types";

const inRange = (date: string, from: string, to: string) => date >= from && date <= to;

/**
 * Profit & loss for bills/expenses dated from..to (inclusive, YYYY-MM-DD),
 * computed live:
 *
 *   Gross Sales      full selling price of every saree sold (bill subtotals)
 * - Discounts        given on those bills
 * = Net Sales        what customers were charged
 * - Cost of Sarees   cost price of the sarees still Sold on those bills
 * = Gross Profit
 * - Expenses         by category, plus extra charges on purchase bills
 * = Net Profit
 *
 * Returned sarees drop out automatically: a revised bill's subtotal/discount/
 * total only cover what's still Sold on it, and only Sold items are costed.
 * Sales are counted when billed, even if part is still due (see `uncollected`).
 *
 * Months from before the app (Past Sales tab: monthly totals, no bills) are
 * added in when the month's 1st day falls inside from..to.
 */
export async function getPnl(from: string, to: string): Promise<PnlReport> {
  const [bills, billItemRows, inventory, expenses, purchases, pastSales] = await Promise.all([
    listBills(),
    readSheet(SHEET.BillItems),
    listInventory(),
    listExpenses(),
    listPurchases(),
    listPastSales(),
  ]);
  const past = pastSales.filter((p) => inRange(`${p.month}-01`, from, to));
  const pastNet = past.reduce((s, p) => s + p.net_sales, 0);
  const pastDiscounts = past.reduce((s, p) => s + p.discounts, 0);
  const pastCost = past.reduce((s, p) => s + p.cost_of_sarees, 0);
  const pastSarees = past.reduce((s, p) => s + p.sarees_sold, 0);

  const periodBills = bills.filter((b) => inRange(b.date, from, to));
  const billNumbers = new Set(periodBills.map((b) => b.bill_number));

  const grossSales =
    periodBills.reduce((sum, b) => sum + b.subtotal, 0) + pastNet + pastDiscounts;
  const discounts = periodBills.reduce((sum, b) => sum + b.discount, 0) + pastDiscounts;
  const netSales = periodBills.reduce((sum, b) => sum + b.total_amount, 0) + pastNet;
  const uncollected = periodBills.reduce((sum, b) => sum + b.amount_due, 0);

  const costByCode = new Map(inventory.map((s) => [s.saree_code, s.cost_price]));
  const soldItems = billItemRows.filter(
    (r) => billNumbers.has(r.bill_number) && (r.item_status || "Sold") === "Sold"
  );
  let costOfSarees = pastCost;
  let sareesMissingCost = 0;
  for (const item of soldItems) {
    const cost = costByCode.get(item.saree_code) ?? 0;
    if (cost <= 0) sareesMissingCost++;
    costOfSarees += cost;
  }
  const grossProfit = netSales - costOfSarees;

  const periodExpenses = expenses.filter((e) => inRange(e.date, from, to));
  const expenseLines: PnlLine[] = EXPENSE_CATEGORIES.map((category) => ({
    label: category,
    amount: periodExpenses.filter((e) => e.category === category).reduce((s, e) => s + e.amount, 0),
  }));
  const purchaseExtras = purchases
    .filter((p) => inRange(p.date, from, to))
    .reduce((sum, p) => sum + p.extra_charges, 0);
  expenseLines.push({ label: "Purchase Extra Charges", amount: purchaseExtras });

  const totalExpenses = expenseLines.reduce((sum, l) => sum + l.amount, 0);

  return {
    from,
    to,
    billCount: periodBills.filter((b) => b.bill_status !== "Returned").length,
    sareesSold: soldItems.length + pastSarees,
    grossSales,
    discounts,
    netSales,
    costOfSarees,
    grossProfit,
    expenses: expenseLines,
    totalExpenses,
    netProfit: grossProfit - totalExpenses,
    uncollected,
    sareesMissingCost,
    pastMonths: past.map((p) => p.month),
    pastNetSales: pastNet,
  };
}
