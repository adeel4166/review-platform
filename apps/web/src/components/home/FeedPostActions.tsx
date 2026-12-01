"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Check, Heart, MessageCircle, Share2 } from "lucide-react";
import { useT } from "@/i18n/client";

const STORAGE_KEY = "rp-saved-reviews";

function readSaved(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Instagram-style post action row: Heart (helpful), Comment/Replies link, Share link, and Bookmark (localStorage save). */
export function FeedPostActions({ reviewId, productSlug, helpfulCount }: { reviewId: string; productSlug: string; helpfulCount: number }) {
  const t = useT();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSaved(readSaved().includes(reviewId));
  }, [reviewId]);

  const toggleSave = () => {
    const list = readSaved();
    const next = list.includes(reviewId) ? list.filter((id) => id !== reviewId) : [...list, reviewId];
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setSaved(next.includes(reviewId));
  };

  const share = async () => {
    const url = `${window.location.origin}/products/${productSlug}#rv-${reviewId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="apx-dashed-top mx-4 mt-4 sm:mx-6 sm:mt-5 flex items-center justify-between pt-3">
      <div className="flex items-center gap-4">
        <Link
          href={`/products/${productSlug}#rv-${reviewId}`}
          aria-label={t("feed.review.helpful", { count: helpfulCount })}
          className="inline-flex min-h-target items-center gap-1.5 text-sm font-medium text-text transition-colors hover:text-link motion-reduce:transition-none"
        >
          <Heart aria-hidden="true" className="apx-like h-5 w-5" />
          {helpfulCount > 0 && <span className="tabular-nums">{helpfulCount}</span>}
        </Link>
        <Link
          href={`/products/${productSlug}#reviews`}
          aria-label={t("feed.review.replies")}
          className="inline-flex min-h-target items-center text-text transition-colors hover:text-link motion-reduce:transition-none"
        >
          <MessageCircle aria-hidden="true" className="h-5 w-5 text-primary-hover" />
        </Link>
        <button
          type="button"
          onClick={share}
          aria-label={copied ? t("feed.linkCopied") : t("feed.review.copyLink")}
          className="inline-flex min-h-target items-center gap-1 text-text transition-colors hover:text-link motion-reduce:transition-none"
        >
          {copied ? <Check aria-hidden="true" className="h-5 w-5 text-success" /> : <Share2 aria-hidden="true" className="h-5 w-5" />}
        </button>
      </div>
      <button
        type="button"
        onClick={toggleSave}
        aria-pressed={saved}
        aria-label={saved ? t("feed.removeSaved") : t("feed.review.save")}
        className={`inline-flex min-h-target items-center transition-colors motion-reduce:transition-none ${saved ? "text-link" : "text-text hover:text-link"}`}
      >
        <Bookmark aria-hidden="true" className={`h-5 w-5 ${saved ? "fill-current" : ""}`} />
      </button>
    </div>
  );
}
