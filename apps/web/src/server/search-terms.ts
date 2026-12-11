/**
 * QA search fixes: user text becomes safe LIKE terms.
 * - `%`, `_` and `\` are escaped (MySQL's default LIKE escape is `\`), so "%" no longer matches every row (user enumeration).
 * - A leading "@" is dropped for handles ("@adeel4166" finds the account).
 * - Multi-word queries match every word somewhere ("hp laptop"), not the exact phrase.
 */
export const likeSafe = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export interface SearchTerms {
  /** Trimmed query as typed (max 100 chars), for display. */
  q: string;
  /** Escaped whole query. */
  text: string;
  /** Escaped handle (leading @ removed); falls back to `text`. */
  handle: string;
  /** Escaped words (max 6), @ removed. */
  words: string[];
}

export function searchTerms(raw: string | null | undefined): SearchTerms {
  const q = (raw ?? "").trim().slice(0, 100);
  const bare = q.replace(/^@+/, "").trim();
  const words = q.split(/\s+/).map((w) => w.replace(/^@+/, "")).filter(Boolean).slice(0, 6);
  return { q, text: likeSafe(bare || q), handle: likeSafe(bare.split(/\s+/)[0] ?? ""), words: words.map(likeSafe) };
}

/** Prisma `where` fragment: every word must match at least one of the fields. */
export const everyWord = <T>(words: string[], fields: (w: string) => T[]): { AND: { OR: T[] }[] } => ({ AND: words.map((w) => ({ OR: fields(w) })) });
