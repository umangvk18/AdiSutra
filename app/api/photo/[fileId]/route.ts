import { Readable } from "stream";
import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/session";
import { getDriveClient, getGoogleAccessToken } from "@/lib/google/auth";

// Allowed thumbnail widths (?w=...). Anything else gets the full photo.
const THUMB_WIDTHS = new Set([200, 400]);

// A Drive file id always points at the same bytes (editing a saree's photo
// uploads a new file with a new id), so the phone can keep a photo for a
// year instead of re-downloading it every visit.
const CACHE_HEADER = "private, max-age=31536000, immutable";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { fileId } = await params;
  const width = Number(new URL(request.url).searchParams.get("w"));
  const drive = getDriveClient();

  if (THUMB_WIDTHS.has(width)) {
    // 1) Google Drive's own thumbnail -- small, fast, and needs no image
    //    library on our server (sharp doesn't load on Vercel).
    try {
      const meta = await drive.files.get({ fileId, fields: "thumbnailLink" });
      const link = meta.data.thumbnailLink;
      if (link && /=s\d+$/.test(link)) {
        const res = await fetch(link.replace(/=s\d+$/, `=s${width}`), {
          headers: { Authorization: `Bearer ${await getGoogleAccessToken()}` },
        });
        if (res.ok) {
          return new Response(await res.arrayBuffer(), {
            headers: {
              "Content-Type": res.headers.get("content-type") ?? "image/jpeg",
              "Cache-Control": CACHE_HEADER,
            },
          });
        }
      }
    } catch (err) {
      console.error("Drive thumbnail failed, trying sharp:", err);
    }

    // 2) Resize it ourselves (works locally; not on Vercel today).
    const fileRes = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "arraybuffer" }
    );
    const original = Buffer.from(fileRes.data as ArrayBuffer);
    try {
      // Loaded lazily so a sharp problem on the host can't break this route.
      const sharp = (await import("sharp")).default;
      const thumb = await sharp(original)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .jpeg({ quality: 72 })
        .toBuffer();
      return new Response(new Uint8Array(thumb), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": CACHE_HEADER },
      });
    } catch (err) {
      console.error("thumbnail failed, serving full photo:", err);
      // 3) Full photo. Short cache so a real thumbnail takes over later.
      return new Response(new Uint8Array(original), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" },
      });
    }
  }

  const fileRes = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "stream" }
  );

  const webStream = Readable.toWeb(
    fileRes.data as unknown as Readable
  ) as ReadableStream<Uint8Array>;

  // Newer googleapis returns a fetch-style Headers object (needs .get());
  // older versions a plain object. Purchase bills can be PDFs, so this matters.
  const headers = fileRes.headers as unknown as
    | { get?: (name: string) => string | null }
    | Record<string, string>
    | undefined;
  const contentType =
    (typeof headers?.get === "function"
      ? headers.get("content-type")
      : (headers as Record<string, string> | undefined)?.["content-type"]) ?? "image/jpeg";

  return new Response(webStream, {
    headers: {
      "Content-Type": contentType,
      // Show PDFs in the browser rather than forcing a download.
      "Content-Disposition": "inline",
      "Cache-Control": CACHE_HEADER,
    },
  });
}
