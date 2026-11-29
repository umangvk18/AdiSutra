// One-time, additive migration for the Purchases feature. Safe to re-run.
//  - Creates the "Purchases" tab with its header row, if missing.
//  - Adds "purchase_id" as the next header on Inventory (column N), if missing.
// It never changes or removes existing data. It refuses to run if the
// Inventory header row isn't exactly what the app expects.
//
// (scripts/init-sheets.ts also handles new installs, but it rewrites every
// header row and re-seeds Attributes, so this narrower script is the one to
// use on a live spreadsheet.)
//
// Usage: npx tsx scripts/add-purchases.ts

import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { google } from "googleapis";

const INVENTORY_BEFORE = [
  "saree_code", "photo_url", "region", "vendor", "material", "design_type", "color",
  "cost_price", "selling_price", "date_received", "status", "date_sold", "bill_number",
];
const PURCHASES_HEADER = [
  "purchase_id", "date", "vendor", "region", "vendor_bill_no", "bill_total",
  "extra_charges", "saree_count", "bill_file_url", "notes",
];

async function main() {
  const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
  const sheets = google.sheets({ version: "v4", auth });
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) throw new Error("Missing GOOGLE_SPREADSHEET_ID");

  const header = ((await sheets.spreadsheets.values.get({ spreadsheetId, range: "Inventory!1:1" })).data
    .values?.[0] ?? []) as string[];

  if (header.length === 14 && header[13] === "purchase_id") {
    console.log("Inventory already has purchase_id -- skipping.");
  } else if (
    header.length === INVENTORY_BEFORE.length &&
    header.every((h, i) => h === INVENTORY_BEFORE[i])
  ) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "Inventory!N1",
      valueInputOption: "RAW",
      requestBody: { values: [["purchase_id"]] },
    });
    console.log("Added purchase_id header to Inventory (column N).");
  } else {
    throw new Error(`Unexpected Inventory header, refusing to change it: ${JSON.stringify(header)}`);
  }

  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: "sheets.properties.title" });
  const titles = new Set((meta.data.sheets ?? []).map((s) => s.properties?.title));
  if (titles.has("Purchases")) {
    console.log("Purchases tab already exists -- skipping.");
  } else {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: "Purchases" } } }] },
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "Purchases!A1",
      valueInputOption: "RAW",
      requestBody: { values: [PURCHASES_HEADER] },
    });
    console.log("Created Purchases tab with header row.");
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
