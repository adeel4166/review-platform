"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useT } from "@/i18n/client";
import { Avatar } from "../ui/Avatar";

/**
 * Phone photos are often 5-15 MB, which is slow on mobile data and can exceed the 10 MB upload limit. Shrink the image in
 * the browser to at most `maxSide` px (JPEG) before uploading. Falls back to the original file if the browser cannot decode it.
 */
async function shrinkImage(file: File, maxSide: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 2 * 1024 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return out && out.size > 0 && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

/** Uploads a profile/cover photo and returns its delivery URL, or throws an Error with a user-facing message. */
async function uploadProfileMedia(kind: "avatar" | "cover", file: File): Promise<string> {
  const body = await shrinkImage(file, kind === "avatar" ? 1024 : 2560);
  const fd = new FormData();
  fd.append("kind", kind);
  fd.append("file", body, body === file ? file.name : `${kind}.jpg`);
  let res: Response;
  try {
    res = await fetch("/api/me/profile-media", { method: "POST", body: fd });
  } catch {
    throw new Error("Network error, please try again");
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
  if (!res.ok || !data.url) throw new Error(data.error?.message ?? "Could not upload photo, please try again");
  return data.url;
}

/** ApexFans-style Profile Cover Banner with inline 1-tap Cloudinary Cover Photo upload for the profile owner. */
export function ProfileCoverBanner({
  initialUrl,
  isOwn,
}: {
  initialUrl: string | null;
  isOwn: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || busy) return;
    setErr(null);
    setBusy(true);
    try {
      setUrl(await uploadProfileMedia("cover", file));
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("profile.media.coverFailed"));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="relative h-32 w-full overflow-hidden bg-gradient-brand sm:h-44">
      {url && (
        <img src={url} alt={t("profile.media.coverAlt")} className="h-full w-full object-cover" />
      )}
      {isOwn && (
        <label className="absolute end-3 top-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/60 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-text shadow-sm backdrop-blur-md transition-colors hover:bg-surface">
          <Camera aria-hidden="true" className="h-3.5 w-3.5 text-link" strokeWidth={2} />
          <span>{busy ? t("profile.media.uploading") : url ? t("profile.media.changeCover") : t("profile.media.addCover")}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} disabled={busy} className="sr-only" />
        </label>
      )}
      {err && (
        <p role="alert" className="absolute bottom-2 end-3 rounded-md bg-danger px-2.5 py-1 text-[11px] font-medium text-on-primary shadow-sm">
          {err}
        </p>
      )}
    </div>
  );
}

/** Circular Trust-Ring Avatar with 1-tap Cloudinary Profile Photo upload for the profile owner. */
export function ProfileAvatarUploader({
  name,
  initialUrl,
  isOwn,
}: {
  name: string;
  initialUrl: string | null;
  isOwn: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || busy) return;
    setErr(null);
    setBusy(true);
    try {
      setUrl(await uploadProfileMedia("avatar", file));
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not upload profile photo");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="relative shrink-0">
      <div className="rounded-full bg-surface p-1 shadow-md">
        <div className="rounded-full bg-gradient-brand p-[2.5px]">
          <div className="rounded-full border-2 border-surface bg-surface">
            <Avatar name={name} src={url} size="lg" />
          </div>
        </div>
      </div>
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-[11px] font-semibold text-white" aria-live="polite">
          {t("profile.media.uploading")}
        </div>
      )}
      {err && (
        <p role="alert" className="absolute start-0 top-full z-20 mt-1 w-48 rounded-md bg-danger px-2.5 py-1 text-[11px] font-medium text-on-primary shadow-sm">
          {err}
        </p>
      )}
      {isOwn && (
        <label
          title={t("profile.media.changePhoto")}
          className="absolute bottom-0.5 end-0.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-surface bg-primary text-on-primary shadow-sm transition-transform hover:scale-105"
        >
          <Camera aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
          <span className="sr-only">{busy ? t("profile.media.uploadingPhoto") : t("profile.media.changePhoto")}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} disabled={busy} className="sr-only" />
        </label>
      )}
    </div>
  );
}
