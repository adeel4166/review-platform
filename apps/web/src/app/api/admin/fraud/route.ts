import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { FRAUD, newAccountReviews, reportMisuse, reviewBursts, sharedIpClusters, voteRings } from "@/server/admin/fraud";

export const dynamic = "force-dynamic";

/** Admin: fraud signals (shared IPs, review bursts, new-account reviews, vote rings, report misuse). */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const [sharedIps, bursts, newAccounts, voteRingRows, misuse] = await Promise.all([
      sharedIpClusters(db), reviewBursts(db), newAccountReviews(db), voteRings(db), reportMisuse(db),
    ]);
    return json({ thresholds: FRAUD, sharedIps, bursts, newAccounts, voteRings: voteRingRows, reportMisuse: misuse });
  });
}
