// Client-side "show last copy instantly, refresh in background" helpers.
//
// - loadCached(url, onData): calls onData right away with the copy saved on
//   this phone (if any), then fetches fresh data and calls onData again only
//   if something changed.
// - apiSend(url, init): use for every save (POST/PATCH). On success it clears
//   the saved copies, so no screen can show pre-save data, and for a short
//   while afterwards reads ask the server to skip its own cache too (see
//   FRESH_HEADER in lib/google/sheets.ts).
// - forceRefresh(): the Refresh button -- same effect as having just saved.

const PREFIX = "adisutra:v1:";
const LAST_WRITE_KEY = "adisutra:lastWrite";
// Slightly longer than the server's cache lifetime (60s).
const FRESH_WINDOW_MS = 75_000;
const FRESH_HEADER = "x-adisutra-fresh";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readLocal(url: string): string | null {
  return storage()?.getItem(PREFIX + url) ?? null;
}

function writeLocal(url: string, text: string): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(PREFIX + url, text);
  } catch {
    // Storage full -- drop the old copies and carry on without saving.
    clearLocalCache();
  }
}

export function clearLocalCache(): void {
  const s = storage();
  if (!s) return;
  for (let i = s.length - 1; i >= 0; i--) {
    const key = s.key(i);
    if (key?.startsWith(PREFIX)) s.removeItem(key);
  }
}

function freshHeaders(): Record<string, string> {
  const last = Number(storage()?.getItem(LAST_WRITE_KEY) ?? 0);
  return Date.now() - last < FRESH_WINDOW_MS ? { [FRESH_HEADER]: "1" } : {};
}

function markWrite(): void {
  clearLocalCache();
  storage()?.setItem(LAST_WRITE_KEY, String(Date.now()));
}

/** Plain GET with the freshness header, no local copy (for edit forms). */
export async function getFresh(url: string): Promise<Response> {
  return fetch(url, { headers: freshHeaders() });
}

/**
 * Shows the saved copy immediately, then the live one. `onData` receives
 * null for a 404 (e.g. a bill that doesn't exist). Returns a cancel
 * function for use as a useEffect cleanup.
 */
export function loadCached<T>(url: string, onData: (data: T | null) => void): () => void {
  let cancelled = false;
  const saved = readLocal(url);
  if (saved !== null) {
    try {
      onData(JSON.parse(saved) as T);
    } catch {
      // Corrupt copy -- ignore, the live fetch below replaces it.
    }
  }

  getFresh(url)
    .then(async (res) => {
      if (res.status === 404) {
        storage()?.removeItem(PREFIX + url);
        if (!cancelled) onData(null);
        return;
      }
      if (!res.ok) {
        // Keep showing the saved copy; with none, tell the screen to stop waiting.
        if (saved === null && !cancelled) onData(null);
        return;
      }
      const text = await res.text();
      if (text === saved) return; // unchanged -- no re-render
      writeLocal(url, text);
      if (!cancelled) onData(JSON.parse(text) as T);
    })
    .catch(() => {
      // Offline or server error: the saved copy (if any) stays on screen.
    });

  return () => {
    cancelled = true;
  };
}

/** Use for every save. Clears saved copies on success. */
export async function apiSend(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.ok) markWrite();
  return res;
}

/** The Refresh button: forget saved copies and read live data for a bit. */
export function forceRefresh(): void {
  markWrite();
}
