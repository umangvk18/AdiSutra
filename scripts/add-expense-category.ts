// One-time, additive migration: adds a "category" header to the Expenses tab
// (column G). Existing rows are left blank -- the app reads a blank category
// as "Saree Work" if the expense is tied to a bill, else "Other".
// Safe to re-run; refuses if the header row isn't what the app expects.
//
// Usage: npx tsx scripts/add-expense-category.ts

import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { google } from "googleapis";

const BEFORE = ["expense_id", "date", "name", "amount", "notes", "bill_number"];

async function main() {
  const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
  const sheets = google.sheets({ version: "v4", auth });
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) throw new Error("Missing GOOGLE_SPREADSHEET_ID");

  const header = ((await sheets.spreadsheets.values.get({ spreadsheetId, range: "Expenses!1:1" })).data
    .values?.[0] ?? []) as string[];

  if (header.length === 7 && header[6] === "category") {
    console.log("Expenses already has category -- skipping.");
    return;
  }
  if (header.length !== BEFORE.length || !header.every((h, i) => h === BEFORE[i])) {
    throw new Error(`Unexpected Expenses header, refusing to change it: ${JSON.stringify(header)}`);
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: "Expenses!G1",
    valueInputOption: "RAW",
    requestBody: { values: [["category"]] },
  });
  console.log("Added category header to Expenses (column G).");
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
