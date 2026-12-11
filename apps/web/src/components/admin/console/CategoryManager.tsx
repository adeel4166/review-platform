"use client";

import { useMemo, useState } from "react";
import { ActionStatus, btnDanger, btnGhost, btnPrimary, field, useAdminAction } from "./actions";

type Cat = { id: string; slug: string; name: string; parentId: string | null; position: number; products: number };

/** Tree view with inline create / edit / delete (move products) for categories. */
export function CategoryManager({ categories }: { categories: Cat[] }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", slug: "", parentId: "", position: "0" });
  const [del, setDel] = useState<{ id: string; moveTo: string } | null>(null);

  const ordered = useMemo(() => {
    const kids = new Map<string | null, Cat[]>();
    for (const c of categories) kids.set(c.parentId, [...(kids.get(c.parentId) ?? []), c]);
    const out: (Cat & { depth: number })[] = [];
    const walk = (p: string | null, depth: number) => { for (const c of kids.get(p) ?? []) { out.push({ ...c, depth }); walk(c.id, depth + 1); } };
    walk(null, 0);
    for (const c of categories) if (!out.some((o) => o.id === c.id)) out.push({ ...c, depth: 0 }); // orphans
    return out;
  }, [categories]);

  const body = () => ({ name: form.name.trim(), ...(form.slug.trim() ? { slug: form.slug.trim() } : {}), parentId: form.parentId || null, position: Number(form.position) || 0 });
  async function create() {
    if (await run("/api/admin/categories", "POST", body())) { setOk("Category created."); setForm({ name: "", slug: "", parentId: "", position: "0" }); }
  }
  async function save(id: string) {
    if (await run(`/api/admin/categories/${id}`, "PATCH", body())) { setOk("Saved."); setEditing(null); }
  }
  async function remove() {
    if (!del) return;
    if (await run(`/api/admin/categories/${del.id}/delete`, "POST", del.moveTo ? { moveTo: del.moveTo } : {})) { setOk("Category deleted."); setDel(null); }
  }
  const startEdit = (c: Cat) => { setEditing(c.id); setDel(null); setForm({ name: c.name, slug: c.slug, parentId: c.parentId ?? "", position: String(c.position) }); };
  const parentSelect = (exclude?: string) => (
    <select value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })} className={field} aria-label="Parent category">
      <option value="">— Top level —</option>
      {ordered.filter((c) => c.id !== exclude).map((c) => <option key={c.id} value={c.id}>{"· ".repeat(c.depth)}{c.name}</option>)}
    </select>
  );

  return (
    <div className="space-y-4">
      {dialog}
      <section className="rounded-lg bg-surface p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-text-muted">New category</h2>
        <div className="grid gap-2 md:grid-cols-[2fr_1.5fr_2fr_0.7fr_auto]">
          <input value={editing ? "" : form.name} disabled={!!editing} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className={field} aria-label="Name" />
          <input value={editing ? "" : form.slug} disabled={!!editing} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="slug (auto)" className={field} aria-label="Slug" />
          {editing ? <select disabled className={field} aria-label="Parent category"><option>—</option></select> : parentSelect()}
          <input value={editing ? "" : form.position} disabled={!!editing} onChange={(e) => setForm({ ...form, position: e.target.value })} inputMode="numeric" className={field} aria-label="Position" />
          <button type="button" disabled={busy || !!editing || form.name.trim().length < 2} onClick={create} className={btnPrimary}>Add</button>
        </div>
      </section>
      <ActionStatus error={error} ok={ok} />
      <ul className="divide-y divide-border rounded-lg bg-surface shadow-sm">
        {ordered.map((c) => (
          <li key={c.id} className="px-4 py-2.5" style={{ paddingInlineStart: `${1 + c.depth * 1.5}rem` }}>
            {editing === c.id ? (
              <div className="grid gap-2 md:grid-cols-[2fr_1.5fr_2fr_0.7fr_auto_auto]">
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} aria-label="Name" />
                <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className={field} aria-label="Slug" />
                {parentSelect(c.id)}
                <input value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} inputMode="numeric" className={field} aria-label="Position" />
                <button type="button" disabled={busy || form.name.trim().length < 2} onClick={() => save(c.id)} className={btnPrimary}>Save</button>
                <button type="button" onClick={() => setEditing(null)} className={btnGhost}>Cancel</button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm"><strong className="text-text">{c.name}</strong> <span className="text-text-muted">/{c.slug} · {c.products} product{c.products === 1 ? "" : "s"} · pos {c.position}</span></span>
                <span className="flex gap-2">
                  <button type="button" onClick={() => startEdit(c)} className={btnGhost}>Edit</button>
                  <button type="button" onClick={() => setDel({ id: c.id, moveTo: "" })} className={btnGhost}>Delete</button>
                </span>
              </div>
            )}
            {del?.id === c.id && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-danger-bg p-2 text-sm">
                {c.products > 0 && (
                  <select value={del.moveTo} onChange={(e) => setDel({ ...del, moveTo: e.target.value })} className={`${field} w-64`} aria-label="Move products to">
                    <option value="">Move {c.products} product(s) to…</option>
                    {ordered.filter((o) => o.id !== c.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                )}
                <button type="button" disabled={busy || (c.products > 0 && !del.moveTo)} onClick={remove} className={btnDanger}>Delete “{c.name}”</button>
                <button type="button" onClick={() => setDel(null)} className={btnGhost}>Cancel</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
