"use client";

import { useState } from "react";
import { td } from "./ui";
import { ActionStatus, btnDanger, btnPrimary, field, useAdminAction } from "./actions";

export interface AffiliateRow {
  code: string;
  domain: string;
  label: string;
  adminTag: string | null;
  importTag: string | null;
  envTag: string | null;
  effective: string | null;
  source: "admin" | "import" | "env" | null;
  products: number;
}

const SOURCE: Record<string, string> = { admin: "This page", import: "Product import settings", env: "Server setting" };

function Row({ row }: { row: AffiliateRow }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [tag, setTag] = useState(row.adminTag ?? "");
  const changed = tag.trim() !== (row.adminTag ?? "");
  async function save() {
    if (await run("/api/admin/affiliate-tags", "PUT", { domain: row.domain, tag: tag.trim() })) setOk("Saved. New clicks use this tag.");
  }
  async function remove() {
    if (!window.confirm(`Remove the tag for ${row.domain}? Buy links on this storefront will use ${row.importTag ?? row.envTag ? "the fallback tag" : "no tag"} from now on.`)) return;
    if (await run("/api/admin/affiliate-tags", "DELETE", { domain: row.domain })) { setTag(""); setOk("Removed."); }
  }
  return (
    <tr>
      {dialog}
      <td className={td}><span className="font-semibold text-text">{row.label}</span><span className="block font-mono text-xs text-text-muted">{row.domain}</span></td>
      <td className={td}>
        <div className="flex min-w-60 items-center gap-2">
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. mystore-20" maxLength={64} className={field} aria-label={`Associates tag for ${row.domain}`} />
          <button type="button" disabled={busy || !changed || tag.trim().length < 2} onClick={save} className={btnPrimary}>Save</button>
          {row.adminTag && <button type="button" disabled={busy} onClick={remove} className={btnDanger}>Remove</button>}
        </div>
        <ActionStatus error={error} ok={ok} />
      </td>
      <td className={td}>
        {row.effective ? <><code className="rounded-sm bg-bg-subtle px-1.5 py-0.5 text-xs">{row.effective}</code><span className="block text-xs text-text-muted">from: {SOURCE[row.source ?? ""]}</span></> : <span className="text-text-muted">No tag (links stay plain)</span>}
      </td>
      <td className={`${td} tabular-nums`}>{row.products}</td>
    </tr>
  );
}

/** One row per Amazon storefront: set, change or remove the Associates tag added to its buy links. */
export function AffiliateTagsManager({ rows }: { rows: AffiliateRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-border bg-bg-subtle text-xs uppercase tracking-wide text-text-muted">
          <tr>{["Storefront", "Your tag", "Used on links", "Live products"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">{rows.map((r) => <Row key={r.domain} row={r} />)}</tbody>
      </table>
    </div>
  );
}
