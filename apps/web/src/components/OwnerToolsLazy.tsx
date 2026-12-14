"use client";

import dynamic from "next/dynamic";

/**
 * Bundle budget: only a review's author sees the edit/proof tools and only the business sees the reply box, so their code
 * (upload checks, proof panel, media status) is split off and downloaded just when one of them is rendered.
 */
export const OwnReviewActions = dynamic(() => import("./OwnReviewActions").then((m) => m.OwnReviewActions));
export const SellerReplyBox = dynamic(() => import("./seller/SellerReplyBox").then((m) => m.SellerReplyBox));
