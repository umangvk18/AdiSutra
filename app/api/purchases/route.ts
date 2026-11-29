import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { withRequestFreshness } from "@/lib/google/sheets";
import { listPurchases, createPurchase } from "@/lib/google/purchases";
import { uploadPurchaseBill, PURCHASE_BILL_TYPES } from "@/lib/google/drive";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const purchases = await withRequestFreshness(request, listPurchases);
  return NextResponse.json({ purchases });
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("bill_file");
  const date = String(form.get("date") ?? "").trim();
  const vendor = String(form.get("vendor") ?? "").trim();
  const region = String(form.get("region") ?? "").trim();
  const vendorBillNo = String(form.get("vendor_bill_no") ?? "").trim();
  const billTotal = Number(form.get("bill_total"));
  const extraCharges = Number(form.get("extra_charges") || 0);
  const sareeCount = Number(form.get("saree_count"));
  const notes = String(form.get("notes") ?? "").trim();

  if (
    !date ||
    !vendor ||
    !region ||
    !Number.isFinite(billTotal) ||
    billTotal <= 0 ||
    !Number.isFinite(extraCharges) ||
    extraCharges < 0 ||
    !Number.isInteger(sareeCount) ||
    sareeCount <= 0
  ) {
    return NextResponse.json(
      { error: "Date, vendor, region, bill total and number of sarees are required" },
      { status: 400 }
    );
  }

  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && !PURCHASE_BILL_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "Bill must be a photo or a PDF" }, { status: 400 });
  }

  try {
    let billFileUrl = "";
    if (hasFile) {
      const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1];
      billFileUrl = await uploadPurchaseBill(
        Buffer.from(await file.arrayBuffer()),
        `purchase-bill-${date}-${Date.now()}.${ext}`,
        file.type
      );
    }

    const purchase = await createPurchase({
      date,
      vendor,
      region,
      vendor_bill_no: vendorBillNo,
      bill_total: billTotal,
      extra_charges: extraCharges,
      saree_count: sareeCount,
      bill_file_url: billFileUrl,
      notes,
    });
    return NextResponse.json({ purchase }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save purchase";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
