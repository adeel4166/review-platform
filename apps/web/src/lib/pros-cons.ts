/**
 * Pros and cons of a review (Sprint 2). They are stored at the end of the review text in a fixed format, so they go through the
 * same AI + human moderation, edit history and versions as the rest of the review (no separate, unmoderated fields):
 *
 *   <review text>
 *
 *   Pros:
 *   - battery lasts two days
 *   Cons:
 *   - heavy
 */
export const PROS_CONS_MAX_ITEMS = 5;
export const PROS_CONS_ITEM_MAX = 120;

/** One item per line; blank lines dropped, leading "-" / "*" / "•" removed, capped in count and length. */
export function cleanItems(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, PROS_CONS_MAX_ITEMS)
    .map((l) => l.slice(0, PROS_CONS_ITEM_MAX));
}

export function composeReviewBody(text: string, pros: string[], cons: string[]): string {
  const parts = [text.trim()];
  if (pros.length) parts.push(`Pros:\n${pros.map((p) => `- ${p}`).join("\n")}`);
  if (cons.length) parts.push(`Cons:\n${cons.map((c) => `- ${c}`).join("\n")}`);
  return parts.join("\n\n");
}

const TAIL = /\n\n((?:(?:Pros|Cons):\n(?:- [^\n]+(?:\n|$))+\n?)+)$/;

/** Splits a stored review body back into its text and its pros/cons lists (bodies without the block come back unchanged). */
export function splitProsCons(body: string): { text: string; pros: string[]; cons: string[] } {
  const m = TAIL.exec(body);
  if (!m) return { text: body, pros: [], cons: [] };
  const pros: string[] = [];
  const cons: string[] = [];
  let current: string[] | null = null;
  for (const line of m[1]!.split("\n")) {
    if (line === "Pros:") current = pros;
    else if (line === "Cons:") current = cons;
    else if (line.startsWith("- ") && current) current.push(line.slice(2).trim());
  }
  return { text: body.slice(0, m.index).trimEnd(), pros, cons };
}
