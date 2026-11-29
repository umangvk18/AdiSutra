// One-time, additive migration: adds "color_family" and "color_family_2"
// headers to Inventory (columns O and P). Existing rows stay blank -- the
// app reads a blank color_family as a guess from the free-typed color (see
// lib/families.ts), until the saree is edited. Safe to re-run; refuses if
// the header row isn't what the app expects.
//
// Usage: npx tsx scripts/add-color-family.ts

import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { google } from "googleapis";

const BEFORE = [
  "saree_code", "photo_url", "region", "vendor", "material", "design_type", "color",
  "cost_price", "selling_price", "date_received", "status", "date_sold", "bill_number", "purchase_id",
];

async function main() {
  const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
  const sheets = google.sheets({ version: "v4", auth });
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) throw new Error("Missing GOOGLE_SPREADSHEET_ID");

  const header = ((await sheets.spreadsheets.values.get({ spreadsheetId, range: "Inventory!1:1" })).data
    .values?.[0] ?? []) as string[];

  if (header.length === 16 && header[14] === "color_family" && header[15] === "color_family_2") {
    console.log("Inventory already has color_family columns -- skipping.");
    return;
  }
  if (header.length !== BEFORE.length || !header.every((h, i) => h === BEFORE[i])) {
    throw new Error(`Unexpected Inventory header, refusing to change it: ${JSON.stringify(header)}`);
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: "Inventory!O1:P1",
    valueInputOption: "RAW",
    requestBody: { values: [["color_family", "color_family_2"]] },
  });
  console.log("Added color_family, color_family_2 headers to Inventory (columns O, P).");
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
