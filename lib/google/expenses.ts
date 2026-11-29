import "server-only";
import { readSheet, appendRowsWithGeneratedIds, updateRowByKey } from "./sheets";
import { SHEET } from "./config";
import { normalizeSheetDate } from "../sheetDate";
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from "../types";

export type { Expense, ExpenseCategory };

export function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return typeof value === "string" && (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

function parseExpense(row: Record<string, string>): Expense {
  const bill_number = row.bill_number ?? "";
  return {
    expense_id: row.expense_id,
    date: normalizeSheetDate(row.date),
    name: row.name,
    amount: Number(row.amount) || 0,
    notes: row.notes ?? "",
    bill_number,
    // Rows from before categories existed: a cost tied to a bill was always a
    // Fall Pico-style saree cost; anything else is "Other" until re-tagged.
    category: isExpenseCategory(row.category) ? row.category : bill_number ? "Saree Work" : "Other",
  };
}

export async function listExpenses(): Promise<Expense[]> {
  const rows = await readSheet(SHEET.Expenses);
  return rows.map(parseExpense).sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function getExpensesForBill(billNumber: string): Promise<Expense[]> {
  const expenses = await listExpenses();
  return expenses.filter((e) => e.bill_number === billNumber);
}

export type NewExpenseInput = {
  date: string;
  name: string;
  amount: number;
  notes: string;
  category: ExpenseCategory;
  bill_number?: string;
};

/** Adds several expenses in one call. */
export async function createExpenses(inputs: NewExpenseInput[]): Promise<Expense[]> {
  const rows = await appendRowsWithGeneratedIds(
    SHEET.Expenses,
    "expense_id",
    "EXP-",
    4,
    (ids) =>
      inputs.map((input, i) => ({
        expense_id: ids[i],
        date: input.date,
        name: input.name.trim(),
        amount: input.amount,
        notes: input.notes.trim(),
        bill_number: input.bill_number ?? "",
        category: input.category,
      })),
    inputs.length
  );
  return rows as unknown as Expense[];
}

export async function createExpense(input: NewExpenseInput): Promise<Expense> {
  const [expense] = await createExpenses([input]);
  return expense;
}

/** Re-tags an expense's category (e.g. old untagged "Other" rows). */
export async function setExpenseCategory(expenseId: string, category: ExpenseCategory): Promise<void> {
  const ok = await updateRowByKey(SHEET.Expenses, "expense_id", expenseId, { category });
  if (!ok) throw new Error(`Expense ${expenseId} not found`);
}

export async function getMonthExpenseTotal(): Promise<number> {
  const expenses = await listExpenses();
  const monthPrefix = new Date().toISOString().slice(0, 7);
  return expenses.filter((e) => e.date.startsWith(monthPrefix)).reduce((sum, e) => sum + e.amount, 0);
}
