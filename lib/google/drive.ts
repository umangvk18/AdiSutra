import "server-only";
import { Readable } from "stream";
import { getDriveClient } from "./auth";
import { getDriveFolderId } from "./config";

/**
 * Compresses a saree photo (max width 1200px, JPEG q80) and uploads it to
 * the configured Drive folder, then sets "anyone with the link can view"
 * so the stored link is directly clickable from the spreadsheet itself
 * (manual verification outside the app).
 *
 * The app itself does NOT load this link directly in <img> tags -- Google's
 * CDN applies hotlink protection to image-embed requests (it works when you
 * navigate to the link directly, but silently fails when embedded), so the
 * UI instead fetches photos through /api/photo/[fileId], which streams the
 * file server-side via this same authenticated Drive client.
 */
export async function uploadSareePhoto(
  fileBuffer: Buffer,
  filename: string
): Promise<string> {
  // sharp is loaded only here (not at module load), so a sharp problem on
  // the host can never take down routes that merely import this file. The
  // phone already resizes/re-encodes to JPEG before upload (lib/clientImage.ts),
  // so if sharp is unavailable we upload that as-is.
  let compressed: Buffer = fileBuffer;
  try {
    const sharp = (await import("sharp")).default;
    compressed = await sharp(fileBuffer)
      .rotate()
      .resize({ width: 1200, withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch (err) {
    console.error("sharp unavailable, uploading photo uncompressed:", err);
  }

  return uploadToDrive(compressed, filename, "image/jpeg", { public: true });
}

export const PURCHASE_BILL_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/**
 * Uploads a vendor's bill (phone photo or PDF) as-is. Unlike saree photos
 * these are NOT shared publicly -- they stay private to the Drive owner
 * (you can still open them from the sheet while signed in to Google), and
 * the app shows them through the authenticated /api/photo proxy.
 */
export async function uploadPurchaseBill(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string
): Promise<string> {
  if (!PURCHASE_BILL_TYPES.includes(mimeType)) {
    throw new Error("Bill must be a photo (JPEG/PNG) or a PDF");
  }
  return uploadToDrive(fileBuffer, filename, mimeType, { public: false });
}

async function uploadToDrive(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  opts: { public: boolean }
): Promise<string> {
  const drive = getDriveClient();
  const created = await drive.files.create({
    requestBody: {
      name: filename,
      parents: [getDriveFolderId()],
    },
    media: {
      mimeType,
      body: Readable.from(buffer),
    },
    fields: "id",
  });

  const fileId = created.data.id;
  if (!fileId) {
    throw new Error("Drive upload did not return a file id");
  }

  if (opts.public) {
    await drive.permissions.create({
      fileId,
      requestBody: { role: "reader", type: "anyone" },
    });
  }

  return `https://drive.google.com/file/d/${fileId}/view`;
}
