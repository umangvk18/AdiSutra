import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { withRequestFreshness } from "@/lib/google/sheets";
import { listInventory, createSaree, type InventoryFilters, type SareeStatus } from "@/lib/google/inventory";
import { uploadSareePhoto } from "@/lib/google/drive";
import { getPurchase } from "@/lib/google/purchases";
import { guessColorFamily, isColorFamily } from "@/lib/families";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const filters: InventoryFilters = {
    status: status === "In Stock" || status === "Sold" ? (status as SareeStatus) : undefined,
    region: searchParams.get("region") ?? undefined,
    material: searchParams.get("material") ?? undefined,
    design_type: searchParams.get("design_type") ?? undefined,
    vendor: searchParams.get("vendor") ?? undefined,
  };

  const items = await withRequestFreshness(request, () => listInventory(filters));
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const photo = form.get("photo");
  if (!(photo instanceof File)) {
    return NextResponse.json({ error: "photo is required" }, { status: 400 });
  }

  const region = String(form.get("region") ?? "").trim();
  const vendor = String(form.get("vendor") ?? "").trim();
  const material = String(form.get("material") ?? "").trim();
  const design_type = String(form.get("design_type") ?? "").trim();
  const color = String(form.get("color") ?? "").trim();
  const cost_price = Number(form.get("cost_price"));
  const selling_price = Number(form.get("selling_price"));
  const date_received = String(form.get("date_received") ?? "").trim();
  // Color family: from the form if valid, else guessed from the color text.
  const familyRaw = String(form.get("color_family") ?? "").trim();
  const color_family = isColorFamily(familyRaw) ? familyRaw : guessColorFamily(color);
  const family2Raw = String(form.get("color_family_2") ?? "").trim();
  const color_family_2 = isColorFamily(family2Raw) && family2Raw !== color_family ? family2Raw : "";
  const purchase_id = String(form.get("purchase_id") ?? "").trim();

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

  if (purchase_id && !(await getPurchase(purchase_id))) {
    return NextResponse.json({ error: `Purchase ${purchase_id} not found` }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await photo.arrayBuffer());
    const photo_url = await uploadSareePhoto(buffer, `saree-${Date.now()}.jpg`);

    const saree = await createSaree({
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
    });

    return NextResponse.json({ saree }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save saree";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
