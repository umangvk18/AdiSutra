// One-time, additive: creates the "Past_Sales" tab (monthly sales totals for
// months before the app existed) and fills in the owner's Jan-Jul 2026
// figures. Cost of sarees is taken at a 20% gross margin (cost = 80% of
// sales), as the owner specified. Safe to re-run: it only adds the rows if
// the tab is empty, and never touches any other tab.
//
// Usage: npx tsx scripts/add-past-sales.ts

import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { google } from "googleapis";

const HEADER = ["month", "net_sales", "discounts", "cost_of_sarees", "sarees_sold", "notes"];
const MARGIN = 0.2;
const SALES: [string, number][] = [
  ["2026-01", 174597],
  ["2026-02", 305193],
  ["2026-03", 144871],
  ["2026-04", 26500],
  ["2026-05", 149400],
  ["2026-06", 294146],
  // Sales before the app's first bill (25 July); the owner confirmed it
  // does not include the app's July bills.
  ["2026-07", 122548],
];

async function main() {
  const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
  const sheets = google.sheets({ version: "v4", auth });
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) throw new Error("Missing GOOGLE_SPREADSHEET_ID");

  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: "sheets.properties.title" });
  const titles = new Set((meta.data.sheets ?? []).map((s) => s.properties?.title));
  if (!titles.has("Past_Sales")) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: "Past_Sales" } } }] },
    });
    console.log("Created Past_Sales tab.");
  }

  const existing = (await sheets.spreadsheets.values.get({ spreadsheetId, range: "Past_Sales!A:F" })).data
    .values ?? [];
  if (existing.length > 1) {
    console.log(`Past_Sales already has ${existing.length - 1} month(s) -- not adding anything.`);
    return;
  }

  const rows = SALES.map(([month, sales]) => [
    month, // RAW below keeps "2026-01" as text, not a date
    sales,
    0,
    Math.round(sales * (1 - MARGIN)),
    0,
    "Monthly total entered before the app; cost at 20% margin",
  ]);
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: "Past_Sales!A1",
    valueInputOption: "RAW",
    requestBody: { values: [HEADER, ...rows] },
  });
  const total = SALES.reduce((s, [, v]) => s + v, 0);
  console.log(`Added ${rows.length} months (Jan-Jul 2026), total sales ${total}.`);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
