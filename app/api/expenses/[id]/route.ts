import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { setExpenseCategory, isExpenseCategory } from "@/lib/google/expenses";

/** Changes an expense's category. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isExpenseCategory(body?.category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  try {
    await setExpenseCategory(id, body.category);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update expense";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
