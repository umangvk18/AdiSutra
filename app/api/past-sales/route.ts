import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { withRequestFreshness } from "@/lib/google/sheets";
import { listPastSales, savePastSale } from "@/lib/google/pastSales";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const pastSales = await withRequestFreshness(request, listPastSales);
  return NextResponse.json({ pastSales });
}

/** Adds a month's totals, or replaces them if that month already exists. */
export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const month = typeof body?.month === "string" ? body.month.trim() : "";
  const netSales = Number(body?.net_sales);
  const discounts = Number(body?.discounts ?? 0);
  const cost = Number(body?.cost_of_sarees);
  const sarees = Number(body?.sarees_sold ?? 0);
  const notes = typeof body?.notes === "string" ? body.notes.trim() : "";

  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    !Number.isFinite(netSales) ||
    netSales < 0 ||
    !Number.isFinite(discounts) ||
    discounts < 0 ||
    !Number.isFinite(cost) ||
    cost < 0 ||
    !Number.isInteger(sarees) ||
    sarees < 0
  ) {
    return NextResponse.json({ error: "Month, sales and cost are required" }, { status: 400 });
  }

  try {
    const saved = await savePastSale({
      month,
      net_sales: netSales,
      discounts,
      cost_of_sarees: cost,
      sarees_sold: sarees,
      notes,
    });
    return NextResponse.json({ pastSale: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
