import { evaluateRules } from "@rp/core";
import { HttpError } from "./http";

const envList = (k: string) => (process.env[k] ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);

/**
 * Social posts, comments and "bought elsewhere" experience posts publish immediately (they have no moderation queue yet), so the
 * operator's deterministic rules run before they are saved: words in MODERATION_BLOCKLIST and links to MODERATION_BAD_URL_HOSTS
 * (both comma-separated env lists, the same ones the worker applies to reviews) are refused with a plain message.
 */
export function assertAllowedText(text: string) {
  const blocklist = envList("MODERATION_BLOCKLIST");
  const badUrlHosts = envList("MODERATION_BAD_URL_HOSTS");
  if (!blocklist.length && !badUrlHosts.length) return;
  const hits = evaluateRules({ blocklist, badUrlHosts, bannedMediaSha256: new Set(), knownTextHashes: new Set() }, { text });
  if (hits.length) throw new HttpError(422, "content_not_allowed", "Your text contains words or links that aren't allowed here. Please edit it and try again.");
}
