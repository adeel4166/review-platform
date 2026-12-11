"use client";

import { useState } from "react";
import { ActionStatus, btnDanger, btnGhost, btnPrimary, field, useAdminAction } from "./actions";

type P = { id: string; name: string; brandName: string | null; categoryId: string; status: string };

/** Edit (name, brand, category, status) or merge a duplicate into another product. Both need a reason (audit log). */
export function ProductAdminActions({ product, categories }: { product: P; categories: { id: string; name: string }[] }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [mode, setMode] = useState<"none" | "edit" | "merge">("none");
  const [f, setF] = useState({ name: product.name, brandName: product.brandName ?? "", categoryId: product.categoryId, status: product.status, reason: "" });
  const [target, setTarget] = useState("");
  async function save() {
    const body = {
      ...(f.name.trim() !== product.name ? { name: f.name.trim() } : {}),
      ...(f.brandName.trim() !== (product.brandName ?? "") ? { brandName: f.brandName.trim() || null } : {}),
      ...(f.categoryId !== product.categoryId ? { categoryId: f.categoryId } : {}),
      ...(f.status !== product.status && ["ACTIVE", "ARCHIVED", "REMOVED"].includes(f.status) ? { status: f.status } : {}),
      reason: f.reason.trim(),
    };
    if (await run(`/api/admin/products/${product.id}`, "PATCH", body)) { setOk("Saved."); setMode("none"); }
  }
  async function merge() {
    if (!window.confirm(`Merge “${product.name}” into ${target}? Reviews move and the old page redirects. This cannot be undone here.`)) return;
    const r = await run<{ moved: number; kept: number }>(`/api/admin/products/${product.id}/merge`, "POST", { targetId: target.trim(), reason: f.reason.trim() });
    if (r) { setOk(`Merged: ${r.moved} review(s) moved${r.kept ? `, ${r.kept} kept (same author already reviewed the target)` : ""}.`); setMode("none"); }
  }
  return (
    <div className="min-w-56 space-y-2">
      {dialog}
      {mode === "none" && (
        <div className="flex gap-2">
          <button type="button" onClick={() => setMode("edit")} className={btnGhost}>Edit</button>
          <button type="button" onClick={() => setMode("merge")} className={btnGhost}>Merge</button>
        </div>
      )}
      {mode === "edit" && (
        <div className="space-y-2">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} aria-label="Name" />
          <input value={f.brandName} onChange={(e) => setF({ ...f, brandName: e.target.value })} placeholder="Brand" className={field} aria-label="Brand" />
          <select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })} className={field} aria-label="Category">{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={field} aria-label="Status">
            {product.status === "PENDING" && <option value="PENDING">PENDING (approve in Product approvals)</option>}
            <option value="ACTIVE">ACTIVE</option><option value="ARCHIVED">ARCHIVED (hidden)</option><option value="REMOVED">REMOVED</option>
          </select>
          <input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Reason (audit log)" className={field} aria-label="Reason" />
          <div className="flex gap-2">
            <button type="button" disabled={busy || f.reason.trim().length < 3} onClick={save} className={btnPrimary}>Save</button>
            <button type="button" onClick={() => setMode("none")} className={btnGhost}>Cancel</button>
          </div>
        </div>
      )}
      {mode === "merge" && (
        <div className="space-y-2">
          <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Merge into product id" className={field} aria-label="Target product id" />
          <input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Reason (audit log)" className={field} aria-label="Reason" />
          <div className="flex gap-2">
            <button type="button" disabled={busy || !target.trim() || f.reason.trim().length < 3} onClick={merge} className={btnDanger}>Merge</button>
            <button type="button" onClick={() => setMode("none")} className={btnGhost}>Cancel</button>
          </div>
        </div>
      )}
      <ActionStatus error={error} ok={ok} />
    </div>
  );
}
