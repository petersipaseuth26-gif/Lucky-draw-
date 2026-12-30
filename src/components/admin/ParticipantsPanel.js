// ===== PATH: src/components/admin/ParticipantsPanel.js  [สร้างใหม่] =====
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useLang } from "@/lib/lang";
import { fetchAll } from "@/lib/db";
import { assignTicketCodes } from "@/lib/importer";
import Modal from "@/components/admin/Modal";
import ParticipantImporter from "@/components/admin/ParticipantImporter";

const EMPTY = { full_name: "", ticket_code: "", contact_info: "" };
const PAGE = 100;

export default function ParticipantsPanel({ notify, onChange }) {
  const { t } = useLang();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [form, setForm] = useState(EMPTY);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);

  const load = useCallback(async () => {
    try {
      setRows(await fetchAll(() => supabase.from("participants").select("*").order("created_at").order("id")));
    } catch (e) {
      notify("error", e.message);
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = () => {
    load();
    onChange();
  };

  const keyword = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      rows.filter(
        (p) =>
          !keyword ||
          p.full_name?.toLowerCase().includes(keyword) ||
          p.ticket_code?.toLowerCase().includes(keyword)
      ),
    [rows, keyword]
  );

  async function add(e) {
    e.preventDefault();
    // เว้นรหัสบัตรไว้ได้ ระบบจะสร้างให้ต่อจากเลขล่าสุด
    const [row] = assignTicketCodes(
      [{ full_name: form.full_name.trim(), ticket_code: form.ticket_code.trim(), contact_info: form.contact_info.trim() }],
      rows.map((r) => r.ticket_code)
    );
    const { error } = await supabase.from("participants").insert(row);
    if (error) return notify("error", error.message);
    setForm(EMPTY);
    notify("success", t("pt_added"));
    changed();
  }

  async function save() {
    const { error } = await supabase
      .from("participants")
      .update({ full_name: edit.full_name, ticket_code: edit.ticket_code, contact_info: edit.contact_info })
      .eq("id", edit.id);
    if (error) return notify("error", error.message);
    setEdit(null);
    notify("success", t("common_saved"));
    changed();
  }

  async function remove() {
    const { error } = await supabase.from("participants").delete().eq("id", del.id);
    setDel(null);
    if (error) return notify("error", error.code === "23503" ? t("pt_delete_fk") : error.message);
    notify("success", t("common_deleted"));
    changed();
  }

  return (
    <section className="ld-card">
      <ParticipantImporter existing={rows} notify={notify} onDone={changed} />

      <hr className="ld-hr" />

      <form className="ld-form" onSubmit={add}>
        <label className="ld-field ld-grow2">
          <span>{t("pt_name")}</span>
          <input className="ld-input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </label>
        <label className="ld-field">
          <span>{t("pt_ticket")}</span>
          <input className="ld-input" placeholder="T001" value={form.ticket_code} onChange={(e) => setForm({ ...form, ticket_code: e.target.value })} />
        </label>
        <label className="ld-field">
          <span>{t("pt_contact")}</span>
          <input className="ld-input" value={form.contact_info} onChange={(e) => setForm({ ...form, contact_info: e.target.value })} />
        </label>
        <button className="ld-btn ld-btn-primary">{t("pt_add")}</button>
      </form>

      <input className="ld-input ld-search" placeholder={t("pt_search")} aria-label={t("pt_search")}
        value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} />

      <div className="ld-scroll">
        <table className="ld-table">
          <thead>
            <tr><th>{t("pt_name")}</th><th>{t("pt_ticket")}</th><th>{t("pt_contact")}</th><th>{t("pt_status")}</th><th></th></tr>
          </thead>
          <tbody>
            {filtered.slice(0, limit).map((p) =>
              edit?.id === p.id ? (
                <tr key={p.id}>
                  <td><input className="ld-input" value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} /></td>
                  <td><input className="ld-input" value={edit.ticket_code} onChange={(e) => setEdit({ ...edit, ticket_code: e.target.value })} /></td>
                  <td><input className="ld-input" value={edit.contact_info ?? ""} onChange={(e) => setEdit({ ...edit, contact_info: e.target.value })} /></td>
                  <td></td>
                  <td className="ld-row-actions">
                    <button className="ld-btn ld-btn-sm ld-btn-primary" onClick={save}>{t("common_save")}</button>
                    <button className="ld-btn ld-btn-sm" onClick={() => setEdit(null)}>{t("common_cancel")}</button>
                  </td>
                </tr>
              ) : (
                <tr key={p.id}>
                  <td><strong>{p.full_name}</strong></td>
                  <td>{p.ticket_code}</td>
                  <td className="ld-muted">{p.contact_info}</td>
                  <td><span className={`ld-badge ${p.is_won ? "won" : "wait"}`}>{p.is_won ? t("pt_won") : t("pt_wait")}</span></td>
                  <td className="ld-row-actions">
                    <button className="ld-btn ld-btn-sm" onClick={() => setEdit(p)}>{t("common_edit")}</button>
                    <button className="ld-btn ld-btn-sm ld-btn-text-danger" onClick={() => setDel(p)}>{t("common_delete")}</button>
                  </td>
                </tr>
              )
            )}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={5} className="ld-empty">{rows.length === 0 ? t("pt_empty") : t("pt_none_match")}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > limit && (
        <button className="ld-btn ld-more" onClick={() => setLimit((l) => l + PAGE)}>
          {t("pt_show_more")} ({filtered.length - limit})
        </button>
      )}

      {del && (
        <Modal title={t("pt_delete_title")} onClose={() => setDel(null)}>
          <p>{t("pt_delete_body", { name: del.full_name })}</p>
          <div className="ld-modal-actions">
            <button className="ld-btn" onClick={() => setDel(null)}>{t("common_cancel")}</button>
            <button className="ld-btn ld-btn-danger" onClick={remove}>{t("common_delete")}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
