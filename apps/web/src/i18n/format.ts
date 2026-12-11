import { en, type MessageKey } from "./en";

export type Messages = Partial<Record<MessageKey, string>>;
/** A translate function bound to one language: same signature as the English `t()`. */
export type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** QA: English counts read "1 reviews". Strings stay shared with the mobile app, so the singular is fixed here, once, after the numbers are in. */
const SINGULARS = /(?<![\d.,])1 (products|reviews|posts|reels|cases|stars|questions|answers|photos|videos|ratings|comments|followers|results|items|sellers|decisions|appeals|replies)\b/g;
const singular = (word: string) => (word === "replies" ? "reply" : word.slice(0, -1));

export function format(template: string, vars: Record<string, string | number> = {}): string {
  const out = template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
  return out.includes("1 ") ? out.replace(SINGULARS, (_, w: string) => `1 ${singular(w)}`) : out;
}

/** Missing translations fall back to English, so a half-translated language never shows a raw key. */
export function makeT(messages: Messages): T {
  return (key, vars = {}) => format(messages[key] ?? en[key], vars);
}
