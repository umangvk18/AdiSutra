import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { getSareeByCode, updateSaree, ConflictError, type UpdateSareeInput } from "@/lib/google/inventory";
import { withRequestFreshness } from "@/lib/google/sheets";
import { uploadSareePhoto } from "@/lib/google/drive";
import { getPurchase } from "@/lib/google/purchases";
import { guessColorFamily, isColorFamily } from "@/lib/families";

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
  // Color family: from the form if valid; if the form doesn't send it (an
  // older app version) keep what's stored; else guess from the color text.
  const familyRaw = String(form.get("color_family") ?? "").trim();
  const color_family = isColorFamily(familyRaw)
    ? familyRaw
    : form.has("color_family")
      ? guessColorFamily(color)
      : existing.color_family;
  const family2Raw = String(form.get("color_family_2") ?? "").trim();
  const color_family_2 = form.has("color_family_2")
    ? isColorFamily(family2Raw) && family2Raw !== color_family
      ? family2Raw
      : ""
    : existing.color_family_2;
  // Only changed when the form sends it, so an older app version can't
  // accidentally unlink a saree from its purchase.
  const purchase_id = form.has("purchase_id")
    ? String(form.get("purchase_id") ?? "").trim()
    : existing.purchase_id;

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

  if (purchase_id && purchase_id !== existing.purchase_id && !(await getPurchase(purchase_id))) {
    return NextResponse.json({ error: `Purchase ${purchase_id} not found` }, { status: 400 });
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
      purchase_id,
      color_family,
      color_family_2,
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
