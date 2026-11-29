import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { getSareeByCode, updateSaree, ConflictError, type UpdateSareeInput } from "@/lib/google/inventory";
import { withRequestFreshness } from "@/lib/google/sheets";
import { uploadSareePhoto } from "@/lib/google/drive";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { code } = await params;
  const saree = await withRequestFreshness(request, () => getSareeByCode(code));
  if (!saree) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ saree });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { code } = await params;
  const existing = await getSareeByCode(code);
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const form = await request.formData();
  const photo = form.get("photo");

  // The saree as this phone first loaded it, for the "someone else changed
  // it meanwhile" check. Optional so older cached app versions still work.
  let expected: Partial<UpdateSareeInput> | undefined;
  try {
    const raw = form.get("expected");
    if (typeof raw === "string" && raw) expected = JSON.parse(raw);
  } catch {
    expected = undefined;
  }

  const region = String(form.get("region") ?? "").trim();
  const vendor = String(form.get("vendor") ?? "").trim();
  const material = String(form.get("material") ?? "").trim();
  const design_type = String(form.get("design_type") ?? "").trim();
  const color = String(form.get("color") ?? "").trim();
  const cost_price = Number(form.get("cost_price"));
  const selling_price = Number(form.get("selling_price"));
  const date_received = String(form.get("date_received") ?? "").trim();

  if (
    !region ||
    !vendor ||
    !material ||
    !design_type ||
    !color ||
    !date_received ||
    !Number.isFinite(cost_price) ||
    !Number.isFinite(selling_price)
  ) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  try {
    let photo_url = existing.photo_url;
    if (photo instanceof File && photo.size > 0) {
      const buffer = Buffer.from(await photo.arrayBuffer());
      photo_url = await uploadSareePhoto(buffer, `saree-${Date.now()}.jpg`);
    }

    const saree = await updateSaree(code, {
      photo_url,
      region,
      vendor,
      material,
      design_type,
      color,
      cost_price,
      selling_price,
      date_received,
    }, expected);

    return NextResponse.json({ saree });
  } catch (err) {
    if (err instanceof ConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : "Failed to update saree";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
