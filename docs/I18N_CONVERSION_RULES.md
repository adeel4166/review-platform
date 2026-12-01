# i18n conversion rules (Sprint 2B)

How to make a file translatable. Repo: `apps/web/src` (Next.js 15 App Router, React 19).

## The engine (already built, do not change it)
- `i18n/en.ts`: English source. `t(key, vars)` returns **English only**. `MessageKey` is the key type. Do not edit `en.ts` itself.
- `i18n/server.ts`: `getT()` for **server components**: `const t = await getT();`. It reads the request's language.
- `i18n/client.tsx`: `useT()` for **client components** (`"use client"`): `const t = useT();`. Also `useLocale()`.
- `i18n/format.ts`: the type `T`, the translate-function type, for helpers that receive `t` as a parameter.
- `components/SiteFooter.tsx` is a finished server example. `components/LanguageSwitcher.tsx` is a finished client example.

## Rules per file
1. **Client files** (first line `"use client"`)
   - Replace `import { t } from "@/i18n/en"` with `import { useT } from "@/i18n/client"`.
   - Keep `type MessageKey` imported from `@/i18n/en` if it is used.
   - Add `const t = useT();` at the top of **every component function** that calls `t(`.
   - Hooks must run before any early `return`, so put the line first in the component.
2. **Server files** (no directive, rendered only by server components)
   - Import `getT` from `@/i18n/server`.
   - Make the component `async` if it is not, and add `const t = await getT();`.
   - `export const metadata = { title: … t(…) … }` becomes:
     `export async function generateMetadata() { const t = await getT(); return { … }; }`
     Keep the same fields.
3. **Files without a directive that a client file imports** (directly or through another file) **are client code**.
   - `getT` (it uses `next/headers`) and async components are not allowed there.
   - For each such file, check who imports it (`grep -rn "from \"@/components/X\"\|from \"./X\"" src`):
     - If any importer is a client file, add `"use client"` and use `useT()`. Only do this if everything it receives from server parents can be serialized (strings, numbers, plain objects, ReactNode children are fine; functions are not).
     - Otherwise, use `getT()`.
     - If neither works cleanly, add an optional prop `t?: T` that defaults to the English `t`, and pass `t` from both kinds of parent.
4. **Helper functions outside components** that call `t()`, and module-level constants built with `t()`:
   - Move the constant into the component.
   - Or give the helper a `t: T` parameter and pass `t` from the component.
   - Never call `useT()` or `getT()` at module level.
5. **Exported signatures used by other files** stay compatible. You may add **optional** parameters or props only. Do not rename exports.
6. **Hardcoded English shown to users** (JSX text, `aria-label`, `placeholder`, `title`, `alt`, user-visible error messages) in your files:
   - Move it into new keys in **your own partition file only**: `i18n/extra/<partition>.ts` (an `as const` object, already created and merged into `en`).
   - Key names: `<area>.<thing>`, for example `qa.ask.label`. Keep `{placeholders}` for values, for example `"Asked by {who} · {date}"`.
   - Do not invent new wording; copy the English exactly.
   - Leave alone: brand names, code identifiers, CSS classes, URLs, `console`/log text, test ids, and server/API error messages from `server/`.
7. **Do not touch**:
   - `server/*.ts`: API messages stay English.
   - `components/admin/**` and `app/admin/**`: staff screens stay English.
   - `i18n/en.ts`, `i18n/config.ts`, `i18n/server.ts`, `i18n/client.tsx`, `i18n/format.ts`, `i18n/messages.ts`.
   - Files outside your list.
8. **Verify before you finish**
   - `cd apps/web && npx tsc --noEmit -p .` must show no errors in **your** files. Other agents are editing other files at the same time, so ignore errors only in files that are not yours.
   - `npx eslint <your files>` must be clean.
   - Run the vitest files that test your components: `npx vitest run <paths>`. Find them with `grep -rln "<ComponentName>" src --include=*.test.*`.
   - Tests render client components without a provider; `useT()` then returns English, so test text stays the same.
   - If a test renders a component you made async, fix the test to `await` it, or keep that component synchronous and pass a `t` prop instead (rule 3).

## Report back
List of files changed, the number of new keys added to your partition file, anything you could not convert and why, and the test/tsc result.
