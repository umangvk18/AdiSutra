import "server-only";
import { readSheet, appendRowsWithGeneratedIds } from "./sheets";
import { SHEET } from "./config";
import type { Expense } from "../types";

export type { Expense };

function parseExpense(row: Record<string, string>): Expense {
  return {
    expense_id: row.expense_id,
    date: row.date,
    name: row.name,
    amount: Number(row.amount) || 0,
    notes: row.notes ?? "",
    bill_number: row.bill_number ?? "",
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
      })),
    inputs.length
  );
  return rows as unknown as Expense[];
}

export async function createExpense(input: NewExpenseInput): Promise<Expense> {
  const [expense] = await createExpenses([input]);
  return expense;
}

export async function getMonthExpenseTotal(): Promise<number> {
  const expenses = await listExpenses();
  const monthPrefix = new Date().toISOString().slice(0, 7);
  return expenses.filter((e) => e.date.startsWith(monthPrefix)).reduce((sum, e) => sum + e.amount, 0);
}
