// Client-only: turns a saree photo into a shareable JPEG with a strip along
// the bottom showing its code (and optionally price), so when a customer
// replies about a photo on WhatsApp you know exactly which saree it is --
// WhatsApp often drops any caption text sent along with images.
// Drawn directly on <canvas> for the same iOS-reliability reasons as
// lib/renderBillImage.ts.
import type { Saree } from "./types";
import { photoProxySrc } from "./photoUrl";

const SAGE_DARK = "#33473F";
const TERRACOTTA = "#D98B5F";
const GOLD = "#C9A15A";
const CREAM = "#F7F1E6";

const MAX_WIDTH = 1200;

function formatPrice(n: number): string {
  return `₹${n.toLocaleString("en-IN")}`;
}

export async function renderSareeShareImage(
  saree: Saree,
  opts: { showPrice: boolean }
): Promise<File> {
  const res = await fetch(photoProxySrc(saree.photo_url));
  if (!res.ok) throw new Error(`Couldn't load the photo for ${saree.saree_code}`);
  const bitmap = await createImageBitmap(await res.blob());

  const width = Math.min(bitmap.width, MAX_WIDTH);
  const photoHeight = Math.round((bitmap.height * width) / bitmap.width);
  const u = width / 600; // layout unit: sizes below are designed for a 600px-wide image
  const stripHeight = Math.round(84 * u);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = photoHeight + stripHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  ctx.drawImage(bitmap, 0, 0, width, photoHeight);
  bitmap.close();

  // Strip
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, photoHeight, width, stripHeight);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, photoHeight, width, Math.max(2, Math.round(3 * u)));

  const pad = 20 * u;
  const font = (weight: string, size: number) =>
    `${weight} ${Math.round(size * u)}px -apple-system, "Segoe UI", Roboto, sans-serif`;

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = SAGE_DARK;
  ctx.font = font("700", 26);
  ctx.fillText(saree.saree_code, pad, photoHeight + 38 * u);

  const details = [saree.material, saree.design_type].filter(Boolean).join(" · ");
  ctx.font = font("400", 18);
  ctx.globalAlpha = 0.75;
  ctx.fillText(details, pad, photoHeight + 66 * u, width * (opts.showPrice ? 0.6 : 0.9));
  ctx.globalAlpha = 1;

  ctx.textAlign = "right";
  if (opts.showPrice) {
    ctx.fillStyle = TERRACOTTA;
    ctx.font = font("700", 28);
    ctx.fillText(formatPrice(saree.selling_price), width - pad, photoHeight + 40 * u);
  }
  ctx.fillStyle = GOLD;
  ctx.font = font("600", 15);
  ctx.fillText("AdiSutra", width - pad, photoHeight + 68 * u);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Couldn't create the image");
  return new File([blob], `${saree.saree_code}.jpg`, { type: "image/jpeg" });
}
