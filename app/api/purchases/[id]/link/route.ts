import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { linkSareesToPurchase } from "@/lib/google/purchases";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const codes: string[] = Array.isArray(body?.codes)
    ? body.codes.filter((c: unknown) => typeof c === "string" && c)
    : [];
  if (codes.length === 0) {
    return NextResponse.json({ error: "Pick at least one saree" }, { status: 400 });
  }

  try {
    const linked = await linkSareesToPurchase(id, codes);
    return NextResponse.json({ linked });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to link sarees";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
