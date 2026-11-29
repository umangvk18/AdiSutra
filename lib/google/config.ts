import "server-only";

export function getSpreadsheetId(): string {
  const id = process.env.GOOGLE_SPREADSHEET_ID;
  if (!id) throw new Error("Missing GOOGLE_SPREADSHEET_ID env var");
  return id;
}

export function getDriveFolderId(): string {
  const id = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!id) throw new Error("Missing GOOGLE_DRIVE_FOLDER_ID env var");
  return id;
}

export const SHEET = {
  Inventory: "Inventory",
  Customers: "Customers",
  Bills: "Bills",
  BillItems: "Bill_Items",
  Attributes: "Attributes",
  Expenses: "Expenses",
  Purchases: "Purchases",
  PastSales: "Past_Sales",
} as const;

export type SheetName = (typeof SHEET)[keyof typeof SHEET];

export const HEADERS: Record<SheetName, readonly string[]> = {
  [SHEET.Inventory]: [
    "saree_code",
    "photo_url",
    "region",
    "vendor",
    "material",
    "design_type",
    "color",
    "cost_price",
    "selling_price",
    "date_received",
    "status",
    "date_sold",
    "bill_number",
    // Our own purchase number (AS-P0001...) this saree came in on -- blank
    // for sarees added before purchases existed.
    "purchase_id",
    // Main color family (lib/families.ts) and an optional second one for a
    // border/pallu. Blank on older rows -- read as a guess from `color`.
    "color_family",
    "color_family_2",
  ],
  // "name" is a legacy column, kept for older rows and for at-a-glance
  // readability in the sheet -- first_name/last_name are the source of
  // truth going forward (see lib/google/customers.ts).
  [SHEET.Customers]: ["customer_id", "name", "phone", "first_name", "last_name"],
  [SHEET.Bills]: [
    "bill_number",
    "customer_id",
    "date",
    "subtotal",
    "discount",
    "total_amount",
    "amount_paid",
    "amount_due",
    "payment_status",
    "bill_status",
    "payment_method",
  ],
  [SHEET.BillItems]: [
    "bill_item_id",
    "bill_number",
    "saree_code",
    "price_at_sale",
    "item_status",
  ],
  [SHEET.Attributes]: ["attribute_type", "value"],
  // bill_number is optional -- blank for general/standalone expenses,
  // populated for a Fall Pico/freight-style cost tied to one specific bill.
  // category is one of EXPENSE_CATEGORIES (lib/types.ts). Rows from before
  // categories existed have it blank -- see parseExpense for how they're read.
  [SHEET.Expenses]: ["expense_id", "date", "name", "amount", "notes", "bill_number", "category"],
  // A vendor's bill for a batch of sarees. purchase_id is OUR number
  // (AS-P0001...); vendor_bill_no is whatever is printed on their bill.
  // bill_total is the bill's grand total; extra_charges is the part of it
  // that isn't any one saree (GST, transport, packing...).
  [SHEET.Purchases]: [
    "purchase_id",
    "date",
    "vendor",
    "region",
    "vendor_bill_no",
    "bill_total",
    "extra_charges",
    "saree_count",
    "bill_file_url",
    "notes",
  ],
  // Monthly totals for sales made before the app existed (no bills for
  // them). month is YYYY-MM. Added into the P&L and the sales chart.
  [SHEET.PastSales]: ["month", "net_sales", "discounts", "cost_of_sarees", "sarees_sold", "notes"],
};

export const ATTRIBUTE_SEED: { attribute_type: string; value: string }[] = [
  ...["Kolkata", "Banaras"].map((value) => ({
    attribute_type: "Region",
    value,
  })),
  ...[
    "Raw Mango Silk",
    "Tussar Silk",
    "Moonga Silk",
    "Tissue",
    "Kora",
    "Linen",
    "Supernet",
    "Banarasi Silk",
  ].map((value) => ({ attribute_type: "Material", value })),
  ...[
    "Katan",
    "Shikargaah",
    "Geometricals",
    "Embroidery",
    "Print",
    "Katha Stitch",
  ].map((value) => ({ attribute_type: "Design", value })),
  ...[
    "Nirmal Fashion (Kolkata)",
    "Navneet Fashion (Kolkata)",
    "Rupdarshi Sarees (Kolkata)",
    "Rangrez (Kolkata)",
    "Nilima (Kolkata)",
    "Mateen (Kolkata)",
    "Kailash (Banaras)",
    "Shalu (Banaras)",
  ].map((value) => ({ attribute_type: "Vendor", value })),
];
