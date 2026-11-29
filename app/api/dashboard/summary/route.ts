import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { withRequestFreshness } from "@/lib/google/sheets";
import { getHomeSummary } from "@/lib/google/bills";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const summary = await withRequestFreshness(request, getHomeSummary);
  return NextResponse.json(summary);
}
