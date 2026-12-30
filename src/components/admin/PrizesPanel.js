// ===== PATH: src/components/admin/PrizesPanel.js  [สร้างใหม่] =====
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useLang } from "@/lib/lang";
import Modal from "@/components/admin/Modal";

const EMPTY = { title: "", description: "", total_quantity: 1, allow_repeat_winner: false };

export default function PrizesPanel({ notify, onChange }) {
  const { t } = useLang();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("prizes").select("*").order("created_at");
    if (error) notify("error", error.message);
    else setRows(data);
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = () => {
    load();
    onChange();
  };

  async function add(e) {
    e.preventDefault();
    const qty = Number(form.total_quantity);
    if (!(qty >= 1)) return notify("error", t("pz_qty_invalid"));
    const { error } = await supabase.from("prizes").insert({
      title: form.title.trim(),
      description: form.description.trim(),
      total_quantity: qty,
      remaining_quantity: qty,
      allow_repeat_winner: form.allow_repeat_winner,
    });
    if (error) return notify("error", error.message);
    setForm(EMPTY);
    notify("success", t("pz_added"));
    changed();
  }

  async function save() {
    const { error } = await supabase
      .from("prizes")
      .update({
        title: edit.title,
        description: edit.description,
        total_quantity: Number(edit.total_quantity),
        remaining_quantity: Number(edit.remaining_quantity),
        allow_repeat_winner: edit.allow_repeat_winner,
      })
      .eq("id", edit.id);
    if (error) return notify("error", error.message);
    setEdit(null);
    notify("success", t("common_saved"));
    changed();
  }

  async function remove() {
    const { error } = await supabase.from("prizes").delete().eq("id", del.id);
    setDel(null);
    if (error) return notify("error", error.code === "23503" ? t("pt_delete_fk") : error.message);
    notify("success", t("common_deleted"));
    changed();
  }

  return (
    <section className="ld-card">
      <form className="ld-form" onSubmit={add}>
        <label className="ld-field ld-grow2">
          <span>{t("pz_title")}</span>
          <input className="ld-input" required placeholder={t("pz_title_ph")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        <label className="ld-field ld-grow2">
          <span>{t("pz_desc")}</span>
          <input className="ld-input" placeholder={t("pz_desc_ph")} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </label>
        <label className="ld-field ld-narrow">
          <span>{t("pz_total")}</span>
          <input className="ld-input" type="number" min="1" required value={form.total_quantity} onChange={(e) => setForm({ ...form, total_quantity: e.target.value })} />
        </label>
        <button className="ld-btn ld-btn-primary">{t("pz_add")}</button>
        <label className="ld-check ld-full">
          <input type="checkbox" checked={form.allow_repeat_winner} onChange={(e) => setForm({ ...form, allow_repeat_winner: e.target.checked })} />
          {t("pz_repeat")}
        </label>
      </form>

      <div className="ld-scroll">
        <table className="ld-table">
          <thead>
            <tr><th>{t("pz_title")}</th><th>{t("pz_desc")}</th><th>{t("pz_total")}</th><th>{t("pz_remaining")}</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((p) =>
              edit?.id === p.id ? (
                <tr key={p.id}>
                  <td><input className="ld-input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></td>
                  <td>
                    <input className="ld-input" value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                    <label className="ld-check">
                      <input type="checkbox" checked={edit.allow_repeat_winner} onChange={(e) => setEdit({ ...edit, allow_repeat_winner: e.target.checked })} />
                      {t("pz_repeat_short")}
                    </label>
                  </td>
                  <td><input className="ld-input ld-num" type="number" value={edit.total_quantity} onChange={(e) => setEdit({ ...edit, total_quantity: e.target.value })} /></td>
                  <td><input className="ld-input ld-num" type="number" value={edit.remaining_quantity} onChange={(e) => setEdit({ ...edit, remaining_quantity: e.target.value })} /></td>
                  <td className="ld-row-actions">
                    <button className="ld-btn ld-btn-sm ld-btn-primary" onClick={save}>{t("common_save")}</button>
                    <button className="ld-btn ld-btn-sm" onClick={() => setEdit(null)}>{t("common_cancel")}</button>
                  </td>
                </tr>
              ) : (
                <tr key={p.id}>
                  <td>
                    <strong>{p.title}</strong>
                    {p.allow_repeat_winner && <span className="ld-badge wait ld-inline">{t("pz_repeat_short")}</span>}
                  </td>
                  <td className="ld-muted">{p.description}</td>
                  <td>{p.total_quantity}</td>
                  <td>
                    <div className="ld-bar" aria-hidden="true">
                      <div style={{ width: `${p.total_quantity ? (Math.max(0, p.remaining_quantity) / p.total_quantity) * 100 : 0}%` }} />
                    </div>
                    <span className={p.remaining_quantity <= 0 ? "ld-muted" : ""}>
                      {p.remaining_quantity <= 0 ? t("pz_out") : t("pz_units", { n: p.remaining_quantity })}
                    </span>
                  </td>
                  <td className="ld-row-actions">
                    <button className="ld-btn ld-btn-sm" onClick={() => setEdit(p)}>{t("common_edit")}</button>
                    <button className="ld-btn ld-btn-sm ld-btn-text-danger" onClick={() => setDel(p)}>{t("common_delete")}</button>
                  </td>
                </tr>
              )
            )}
            {!loading && rows.length === 0 && <tr><td colSpan={5} className="ld-empty">{t("pz_empty")}</td></tr>}
          </tbody>
        </table>
      </div>

      {del && (
        <Modal title={t("pt_delete_title")} onClose={() => setDel(null)}>
          <p>{t("pt_delete_body", { name: del.title })}</p>
          <div className="ld-modal-actions">
            <button className="ld-btn" onClick={() => setDel(null)}>{t("common_cancel")}</button>
            <button className="ld-btn ld-btn-danger" onClick={remove}>{t("common_delete")}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
