import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { withRequestFreshness } from "@/lib/google/sheets";
import { listExpenses, createExpense, isExpenseCategory } from "@/lib/google/expenses";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const expenses = await withRequestFreshness(request, listExpenses);
  return NextResponse.json({ expenses });
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const date = typeof body?.date === "string" ? body.date.trim() : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const amount = Number(body?.amount);
  const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
  // Older cached app versions don't send a category -- file those as Other.
  const category = body?.category === undefined ? "Other" : body.category;

  if (!date || !name || !Number.isFinite(amount) || amount <= 0 || !isExpenseCategory(category)) {
    return NextResponse.json(
      { error: "date, name, a positive amount and a valid category are required" },
      { status: 400 }
    );
  }

  const expense = await createExpense({ date, name, amount, notes, category });
  return NextResponse.json({ expense }, { status: 201 });
}
