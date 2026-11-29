"use client";

import { useState } from "react";
import type { Saree } from "@/lib/types";
import { renderSareeShareImage } from "@/lib/renderSareeShareImage";

const SHOW_PRICE_KEY = "adisutra:sharePrice";

type Props = {
  sarees: Saree[];
  onClose: () => void;
  onShared: () => void;
};

/**
 * Two steps on purpose: "Prepare" builds the labelled photos (can take a
 * few seconds), then "Send" opens the phone's share sheet instantly. iPhones
 * only open the share sheet if it happens right after a tap, so it can't
 * wait for the photos to be built first.
 */
export function ShareSareesSheet({ sarees, onClose, onShared }: Props) {
  const [showPrice, setShowPrice] = useState(() => {
    try {
      return localStorage.getItem(SHOW_PRICE_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [files, setFiles] = useState<File[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const withPhoto = sarees.filter((s) => s.photo_url);
  const withoutPhoto = sarees.length - withPhoto.length;

  function togglePrice() {
    const next = !showPrice;
    setShowPrice(next);
    setFiles(null); // photos must be rebuilt with/without the price
    try {
      localStorage.setItem(SHOW_PRICE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }

  async function prepare() {
    setError(null);
    setProgress(0);
    try {
      const built: File[] = [];
      for (const saree of withPhoto) {
        built.push(await renderSareeShareImage(saree, { showPrice }));
        setProgress(built.length);
      }
      setFiles(built);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't prepare the photos");
    } finally {
      setProgress(null);
    }
  }

  const canShareFiles =
    files !== null &&
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files });

  async function send() {
    if (!files) return;
    setError(null);
    try {
      await navigator.share({ files });
      onShared();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return; // closed the share menu
      setError(err instanceof Error ? err.message : "Couldn't open sharing");
    }
  }

  function download() {
    for (const file of files ?? []) {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      URL.revokeObjectURL(url);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="w-full rounded-t-3xl bg-cream p-5 pb-8"
        style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl text-sage">
            Share {withPhoto.length} saree{withPhoto.length === 1 ? "" : "s"}
          </h2>
          <button onClick={onClose} className="text-2xl text-sage-dark/60" aria-label="Close">
            ×
          </button>
        </div>

        <label className="mb-2 flex items-center justify-between rounded-xl border border-gold/30 bg-white px-4 py-3">
          <span className="text-sage-dark">Show price on photos</span>
          <input type="checkbox" checked={showPrice} onChange={togglePrice} className="h-5 w-5 accent-sage" />
        </label>
        <p className="mb-4 text-xs text-sage-dark/60">
          Each photo gets a strip with the saree code{showPrice ? " and price" : ""}, so you know which
          one a customer means when they reply.
        </p>

        {withoutPhoto > 0 && (
          <p className="mb-3 text-sm text-terracotta">
            {withoutPhoto} selected saree{withoutPhoto === 1 ? " has" : "s have"} no photo and will be skipped.
          </p>
        )}

        {files === null ? (
          <button
            onClick={prepare}
            disabled={progress !== null || withPhoto.length === 0}
            className="w-full rounded-2xl bg-sage py-4 text-lg font-medium text-cream disabled:opacity-60"
          >
            {progress !== null ? `Preparing ${progress} of ${withPhoto.length}...` : "Prepare Photos"}
          </button>
        ) : canShareFiles ? (
          <button
            onClick={send}
            className="w-full rounded-2xl bg-[#25D366] py-4 text-lg font-medium text-white"
          >
            Send on WhatsApp
          </button>
        ) : (
          <>
            <p className="mb-3 text-sm text-sage-dark/70">
              This browser can&apos;t share photos directly. Download them, then attach in WhatsApp.
            </p>
            <button
              onClick={download}
              className="w-full rounded-2xl bg-sage py-4 text-lg font-medium text-cream"
            >
              Download {files.length} Photo{files.length === 1 ? "" : "s"}
            </button>
          </>
        )}
        {files !== null && canShareFiles && (
          <p className="mt-2 text-center text-xs text-sage-dark/60">
            Pick WhatsApp, then the person to send to.
          </p>
        )}

        {error && <p className="mt-3 text-center text-terracotta">{error}</p>}
      </div>
    </div>
  );
}
