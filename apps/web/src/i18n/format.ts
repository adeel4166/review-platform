import { en, type MessageKey } from "./en";

export type Messages = Partial<Record<MessageKey, string>>;
/** A translate function bound to one language: same signature as the English `t()`. */
export type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function format(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Missing translations fall back to English, so a half-translated language never shows a raw key. */
export function makeT(messages: Messages): T {
  return (key, vars = {}) => format(messages[key] ?? en[key], vars);
}
