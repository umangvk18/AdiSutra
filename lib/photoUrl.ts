// Client-safe (no "server-only"): converts a stored Drive "shareable link"
// (https://drive.google.com/file/d/<fileId>/view) into our own proxy path,
// which the UI uses instead of the Drive link directly -- see lib/google/drive.ts
// for why the raw Drive link doesn't work reliably in <img> tags.
//
// Pass `width` (200 or 400) for a small thumbnail -- use it in lists and
// grids, and the full photo only where it's shown large.
export function photoProxySrc(photoUrl: string, width?: 200 | 400): string {
  const match = photoUrl.match(/\/d\/([^/]+)/);
  const fileId = match?.[1];
  if (!fileId) return photoUrl;
  return width ? `/api/photo/${fileId}?w=${width}` : `/api/photo/${fileId}`;
}
