import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { getSheetsClient } from "./auth";
import { HEADERS, SHEET, getSpreadsheetId, type SheetName } from "./config";

function columnLetter(index: number): string {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export type SheetRow = Record<string, string>;

// ---------------------------------------------------------------------------
// Read cache
//
// Every screen used to re-download whole tabs from Google on every visit
// (each call ~0.3-1.5s, several per screen). Now the server keeps a copy of
// every tab in memory for CACHE_TTL_MS, and a cache miss fetches ALL tabs in
// a single batchGet call -- so the next screens are instant too.
//
// Correctness rules:
//  - Any write through the app drops that tab from the cache immediately.
//  - Reads that a write *depends on* (e.g. "is this saree still In Stock?",
//    "which row is AS-1510 on?", "what's the next id?") always go to the live
//    sheet -- either explicitly (readSheetFresh) or because the whole operation
//    runs inside withFreshReads(). So the cache can never cause a bad write.
//  - A client that has just written sends FRESH_HEADER on its reads for a
//    short while, which bypasses the cache -- this covers the case where the
//    host runs more than one server instance and another instance still holds
//    an older copy.
//  - Edits made by hand in the Google Sheet show up within CACHE_TTL_MS (or
//    immediately via the app's Refresh button, which sends FRESH_HEADER).
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 60_000;
export const FRESH_HEADER = "x-adisutra-fresh";

type CacheEntry = { rows: SheetRow[]; fetchedAt: number };
type CacheState = {
  entries: Map<SheetName, CacheEntry>;
  // Bumped on every invalidation, so a fetch that started before a write
  // can't store its (now outdated) result afterwards.
  generation: Map<SheetName, number>;
  inflightAll: Promise<void> | null;
};

// Kept on globalThis so dev-mode module reloads don't create duplicate caches.
const globalForCache = globalThis as unknown as { __adisutraSheetCache?: CacheState };
const cache: CacheState = (globalForCache.__adisutraSheetCache ??= {
  entries: new Map(),
  generation: new Map(),
  inflightAll: null,
});

const freshScope = new AsyncLocalStorage<boolean>();

/** Runs `fn` with every readSheet() inside it going to the live sheet. */
export function withFreshReads<T>(fn: () => Promise<T>): Promise<T> {
  return freshScope.run(true, fn);
}

/** For GET route handlers: honors the client's "I just wrote, read fresh" header. */
export function withRequestFreshness<T>(request: Request, fn: () => Promise<T>): Promise<T> {
  return request.headers.get(FRESH_HEADER) ? withFreshReads(fn) : fn();
}

function invalidate(sheetName: SheetName): void {
  cache.entries.delete(sheetName);
  cache.generation.set(sheetName, (cache.generation.get(sheetName) ?? 0) + 1);
}

function rowsToObjects(rows: string[][]): SheetRow[] {
  if (rows.length === 0) return [];
  const [header, ...body] = rows;
  return body.map((row) => {
    const obj: SheetRow = {};
    header.forEach((h, i) => {
      obj[h] = row[i] ?? "";
    });
    return obj;
  });
}

/** One batchGet for several tabs; stores results unless a write happened meanwhile. */
async function fetchSheets(names: SheetName[]): Promise<Map<SheetName, SheetRow[]>> {
  const startGen = new Map(names.map((n) => [n, cache.generation.get(n) ?? 0]));
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  let valueRanges: { values?: unknown[][] | null }[];
  try {
    const res = await sheets.spreadsheets.values.batchGet({
      spreadsheetId,
      ranges: names.map((n) => `${n}!A:Z`),
    });
    valueRanges = res.data.valueRanges ?? [];
  } catch (err) {
    // One missing tab (e.g. a new feature's tab not created yet) fails the
    // whole batch. Fall back to reading tabs one by one, treating only a
    // missing tab as empty -- any other error is still raised.
    if (!(err instanceof Error && /Unable to parse range/i.test(err.message))) throw err;
    valueRanges = await Promise.all(
      names.map(async (n) => {
        try {
          const r = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${n}!A:Z` });
          return r.data;
        } catch (e) {
          if (e instanceof Error && /Unable to parse range/i.test(e.message)) {
            console.error(`Sheet tab "${n}" is missing -- treating it as empty`);
            return { values: [] };
          }
          throw e;
        }
      })
    );
  }
  const result = new Map<SheetName, SheetRow[]>();
  const now = Date.now();
  valueRanges.forEach((vr, i) => {
    const name = names[i];
    const rows = rowsToObjects((vr.values ?? []) as string[][]);
    result.set(name, rows);
    if ((cache.generation.get(name) ?? 0) === startGen.get(name)) {
      cache.entries.set(name, { rows, fetchedAt: now });
    }
  });
  return result;
}

// Fresh reads requested in the same tick (e.g. several Promise.all branches)
// are grouped into one batchGet.
let pendingFresh: { names: Set<SheetName>; promise: Promise<Map<SheetName, SheetRow[]>> } | null =
  null;

/** Reads a tab straight from Google, bypassing (but refreshing) the cache. */
export async function readSheetFresh(sheetName: SheetName): Promise<SheetRow[]> {
  if (!pendingFresh) {
    const names = new Set<SheetName>();
    const promise = new Promise<Map<SheetName, SheetRow[]>>((resolve, reject) => {
      setTimeout(() => {
        pendingFresh = null;
        fetchSheets([...names]).then(resolve, reject);
      }, 0);
    });
    pendingFresh = { names, promise };
  }
  pendingFresh.names.add(sheetName);
  const result = await pendingFresh.promise;
  return result.get(sheetName) ?? [];
}

/** Reads every row in a sheet as an object keyed by its header row (cached). */
export async function readSheet(sheetName: SheetName): Promise<SheetRow[]> {
  if (freshScope.getStore()) return readSheetFresh(sheetName);

  const hit = cache.entries.get(sheetName);
  if (hit && Date.now() - hit.fetchedAt < CACHE_TTL_MS) return hit.rows;

  // Miss: load every tab in one call, shared by all concurrent callers.
  if (!cache.inflightAll) {
    cache.inflightAll = fetchSheets(Object.values(SHEET))
      .then(() => undefined)
      .finally(() => {
        cache.inflightAll = null;
      });
  }
  await cache.inflightAll;
  const loaded = cache.entries.get(sheetName);
  // If a write invalidated this tab while we were loading, read it live.
  return loaded ? loaded.rows : readSheetFresh(sheetName);
}

/** Drops the whole server cache (used by the app's Refresh button). */
export function clearSheetCache(): void {
  for (const name of Object.values(SHEET)) invalidate(name);
}

// ---------------------------------------------------------------------------
// Writes -- always based on live data, and always invalidate the cache.
// ---------------------------------------------------------------------------

/** Parses the first row number out of an A1 range like "Bills!A12:K14". */
function firstRowOfRange(range: string | null | undefined): number | null {
  const match = range?.match(/![A-Z]+(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

/** Appends rows in one call, ordering values to match the sheet's header. Returns the first written row number. */
export async function appendRows(
  sheetName: SheetName,
  rows: Record<string, string | number>[]
): Promise<number | null> {
  if (rows.length === 0) return null;
  const sheets = getSheetsClient();
  const header = HEADERS[sheetName];
  const values = rows.map((row) => header.map((h) => row[h] ?? ""));
  try {
    const res = await sheets.spreadsheets.values.append({
      spreadsheetId: getSpreadsheetId(),
      range: `${sheetName}!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values },
    });
    return firstRowOfRange(res.data.updates?.updatedRange);
  } finally {
    invalidate(sheetName);
  }
}

/** Appends one row, ordering values to match the sheet's declared header. */
export async function appendRow(
  sheetName: SheetName,
  row: Record<string, string | number>
): Promise<void> {
  await appendRows(sheetName, [row]);
}

/**
 * Applies several row patches in one call. Each row is located by its key
 * on a live read taken immediately before writing, and the full row is
 * written back. Throws (writing nothing) if any key isn't found.
 */
export async function updateRowsByKey(
  sheetName: SheetName,
  keyColumn: string,
  updates: { key: string; patch: Record<string, string | number> }[]
): Promise<void> {
  if (updates.length === 0) return;
  const sheets = getSheetsClient();
  const header = HEADERS[sheetName];
  const lastCol = columnLetter(header.length - 1);
  const rows = await readSheetFresh(sheetName);

  // Apply patches cumulatively so two updates to the same key both land.
  const pending = new Map<number, Record<string, string | number>>();
  for (const { key, patch } of updates) {
    const rowIndex = rows.findIndex((r) => r[keyColumn] === key);
    if (rowIndex === -1) throw new Error(`${key} not found in ${sheetName}`);
    pending.set(rowIndex, { ...(pending.get(rowIndex) ?? rows[rowIndex]), ...patch });
  }

  const data = [...pending.entries()].map(([rowIndex, merged]) => {
    const rowNumber = rowIndex + 2; // +1 for header row, +1 for 1-based indexing
    return {
      range: `${sheetName}!A${rowNumber}:${lastCol}${rowNumber}`,
      values: [header.map((h) => merged[h] ?? "")],
    };
  });

  try {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: getSpreadsheetId(),
      requestBody: { valueInputOption: "USER_ENTERED", data },
    });
  } finally {
    invalidate(sheetName);
  }
}

/**
 * Finds the row where `keyColumn` === `keyValue` (on a live read), merges
 * `patch` into it, and writes the full row back. Returns false if no
 * matching row was found.
 */
export async function updateRowByKey(
  sheetName: SheetName,
  keyColumn: string,
  keyValue: string,
  patch: Record<string, string | number>
): Promise<boolean> {
  try {
    await updateRowsByKey(sheetName, keyColumn, [{ key: keyValue, patch }]);
    return true;
  } catch (err) {
    if (err instanceof Error && err.message.endsWith(`not found in ${sheetName}`)) return false;
    throw err;
  }
}

function maxIdNumber(rows: SheetRow[], idColumn: string, prefix: string): number {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const row of rows) {
    const match = row[idColumn]?.match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return max;
}

function formatId(prefix: string, n: number, digits: number): string {
  return `${prefix}${String(n).padStart(digits, "0")}`;
}

/** Reads the highest existing `prefix<digits>` id in a column (live) and returns the next one. */
export async function getNextId(
  sheetName: SheetName,
  idColumn: string,
  prefix: string,
  digits: number
): Promise<string> {
  const rows = await readSheetFresh(sheetName);
  return formatId(prefix, maxIdNumber(rows, idColumn, prefix) + 1, digits);
}

/**
 * Generates consecutive ids for several new rows, appends them in one call,
 * then verifies each id is unique. If another phone saved at the same
 * moment and grabbed the same id, our rows are re-numbered *in place*
 * (never appended again), so a collision can't leave duplicate rows behind.
 */
export async function appendRowsWithGeneratedIds<T extends Record<string, string | number>>(
  sheetName: SheetName,
  idColumn: string,
  prefix: string,
  digits: number,
  buildRows: (ids: string[]) => T[],
  count: number
): Promise<T[]> {
  if (count === 0) return [];
  const sheets = getSheetsClient();
  const header = HEADERS[sheetName];
  const idColIndex = header.indexOf(idColumn);
  const idCol = columnLetter(idColIndex);

  const before = await readSheetFresh(sheetName);
  const start = maxIdNumber(before, idColumn, prefix) + 1;
  let ids = Array.from({ length: count }, (_, i) => formatId(prefix, start + i, digits));
  let rows = buildRows(ids);
  const firstRow = await appendRows(sheetName, rows);

  if (firstRow === null) {
    throw new Error(`Saved, but could not confirm a unique ${idColumn} -- please check the sheet`);
  }
  const ourIndex = firstRow - 2; // sheet row number -> index in readSheet() rows

  for (let attempt = 0; attempt < 5; attempt++) {
    const after = await readSheetFresh(sheetName);
    for (let i = 0; i < count; i++) {
      if (after[ourIndex + i]?.[idColumn] !== ids[i]) {
        throw new Error(`Saved, but rows in ${sheetName} moved unexpectedly -- please check the sheet`);
      }
    }
    // Tie-break: whichever row reached the sheet first keeps a contested id;
    // only the later one is renumbered. (If both sides renumbered, they would
    // keep picking the same new id forever.)
    const firstIndexOf = new Map<string, number>();
    after.forEach((r, idx) => {
      if (!firstIndexOf.has(r[idColumn])) firstIndexOf.set(r[idColumn], idx);
    });
    if (ids.every((id, i) => firstIndexOf.get(id) === ourIndex + i)) return rows;

    // We lost a collision: move our rows to fresh ids beyond anything now in the sheet.
    const next = maxIdNumber(after, idColumn, prefix) + 1;
    ids = Array.from({ length: count }, (_, i) => formatId(prefix, next + i, digits));
    rows = buildRows(ids);
    try {
      await sheets.spreadsheets.values.update({
        spreadsheetId: getSpreadsheetId(),
        range: `${sheetName}!${idCol}${firstRow}:${idCol}${firstRow + count - 1}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: ids.map((id) => [id]) },
      });
    } finally {
      invalidate(sheetName);
    }
  }
  throw new Error(`Failed to generate a unique ${idColumn} after 5 attempts`);
}

/** Single-row convenience wrapper around appendRowsWithGeneratedIds. */
export async function appendRowWithGeneratedId<T extends Record<string, string | number>>(
  sheetName: SheetName,
  idColumn: string,
  prefix: string,
  digits: number,
  buildRow: (id: string) => T
): Promise<T> {
  const [row] = await appendRowsWithGeneratedIds(
    sheetName,
    idColumn,
    prefix,
    digits,
    (ids) => [buildRow(ids[0])],
    1
  );
  return row;
}
