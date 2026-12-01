import type { Locale } from "./config";
import type { Messages } from "./format";
import { fr } from "./fr";
import { it } from "./it";
import { de } from "./de";
import { ur } from "./ur";

/** Translations per language. English is the source (en.ts); other languages may miss keys and then show English. */
export const MESSAGES: Record<Locale, Messages> = { en: {}, fr, it, de, ur };
