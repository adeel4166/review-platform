"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

/** Compact Instagram-style Follow / Following button for post & feed headers. */
export function PostFollowButton({
  authorId,
  initialFollowId,
  signedIn,
}: {
  authorId: string;
  initialFollowId: string | null;
  signedIn: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [followId, setFollowId] = useState<string | null>(initialFollowId);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!signedIn) {
      router.push("/login");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (followId) {
        const prev = followId;
        setFollowId(null);
        const res = await fetch(`/api/follows/${prev}`, { method: "DELETE" });
        if (!res.ok) setFollowId(prev);
      } else {
        const res = await fetch("/api/follows", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ targetType: "USER", targetId: authorId }),
        });
        if (res.ok) {
          const data = (await res.json()) as { id?: string };
          if (data.id) setFollowId(data.id);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={!!followId}
      className={`inline-flex h-8 shrink-0 items-center rounded-full px-4 text-xs font-bold transition-colors disabled:opacity-60 ${
        followId
          ? "bg-bg text-text-muted hover:bg-primary-subtle hover:text-link"
          : "bg-primary text-on-primary hover:bg-primary-hover"
      }`}
    >
      {followId ? t("follow.following") : t("follow.follow")}
    </button>
  );
}
