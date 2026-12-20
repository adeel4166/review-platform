"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";

export interface PhotoSearchLabels { button: string; busy: string; note: string; error: string }

/** Shrinks the photo in the browser first: smaller upload, and EXIF data (location) is dropped. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("encode"))), "image/jpeg", 0.85));
}

export function PhotoSearch({ labels }: { labels: PhotoSearchLabels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search(file: File) {
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("photo", await shrink(file), "photo.jpg");
      const res = await fetch("/api/find/identify", { method: "POST", body });
      const data = (await res.json().catch(() => null)) as { query?: string; type?: string; error?: { message?: string } } | null;
      if (!res.ok || !data?.query) throw new Error(data?.error?.message ?? "");
      router.push(`/find?${new URLSearchParams({ q: data.query, type: data.type ?? "", photo: "1" })}`);
    } catch (e) {
      setError((e instanceof Error && e.message) || labels.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <label className="apx-btn-soft inline-flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm focus-within:ring-2 focus-within:ring-primary">
        <Camera aria-hidden="true" className="h-4 w-4" />
        {busy ? labels.busy : labels.button}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void search(f); }} />
      </label>
      <p className="mt-1.5 text-xs text-text-muted">{labels.note}</p>
      {error && <p role="alert" className="mt-1.5 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
