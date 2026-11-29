import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { withRequestFreshness } from "@/lib/google/sheets";
import { getInsights } from "@/lib/google/insights";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to) || from > to) {
    return NextResponse.json({ error: "from and to must be dates, from <= to" }, { status: 400 });
  }
  // The business runs on Indian time; the server's clock is UTC.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const report = await withRequestFreshness(request, () => getInsights(from, to, today));
  return NextResponse.json(report);
}
