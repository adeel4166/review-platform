"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useT } from "@/i18n/client";
import { Avatar } from "../ui/Avatar";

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
      const fd = new FormData();
      fd.append("kind", "cover");
      fd.append("file", file);
      const res = await fetch("/api/me/profile-media", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
      if (!res.ok || !data.url) {
        setErr(data.error?.message ?? t("profile.media.coverFailed"));
        return;
      }
      setUrl(data.url);
      router.refresh();
    } catch {
      setErr(t("profile.media.coverNetwork"));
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

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || busy) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("kind", "avatar");
      fd.append("file", file);
      const res = await fetch("/api/me/profile-media", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string };
      if (res.ok && data.url) {
        setUrl(data.url);
        router.refresh();
      }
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
