// ===== PATH: src/components/admin/ParticipantImporter.js  [สร้างใหม่] =====
"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import { supabase } from "@/lib/supabaseClient";
import { useLang } from "@/lib/lang";
import {
  assignTicketCodes, dedupe, guessColumns, insertParticipants, parsePasted, rowsFromGrid,
} from "@/lib/importer";

// นำเข้ารายชื่อ 2 วิธี: วางข้อความ และ Google Sheets (มีตัวอย่างก่อนยืนยันเสมอ)
export default function ParticipantImporter({ existing, notify, onDone }) {
  const { t } = useLang();
  const [mode, setMode] = useState("paste");
  const [text, setText] = useState("");
  const [sheetUrl, setSheetUrl] = useState("");
  const [grid, setGrid] = useState(null); // ตารางที่ดึงจาก Google Sheets
  const [hasHeader, setHasHeader] = useState(true);
  const [cols, setCols] = useState({ name: 0, ticket: -1, contact: -1 });
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  // แปลงข้อมูลดิบ → ตัดซ้ำ → สร้างรหัสบัตรที่ขาด
  const prepared = useMemo(() => {
    let rows = [];
    if (mode === "paste") rows = parsePasted(text);
    else if (grid) rows = rowsFromGrid(grid, { hasHeader, ...cols });
    const { unique, duplicates } = dedupe(rows, existing);
    return {
      total: rows.length,
      duplicates,
      list: assignTicketCodes(unique, existing.map((e) => e.ticket_code)),
    };
  }, [mode, text, grid, hasHeader, cols, existing]);

  async function loadSheet() {
    setLoadingSheet(true);
    setGrid(null);
    try {
      const res = await fetch(`/api/sheet?url=${encodeURIComponent(sheetUrl.trim())}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "FETCH_FAILED");
      }
      const parsed = Papa.parse(await res.text(), { skipEmptyLines: "greedy" });
      const rows = parsed.data.map((r) => r.map((c) => String(c ?? "")));
      if (!rows.length) throw new Error("EMPTY");
      setGrid(rows);
      setCols(guessColumns(rows[0]));
    } catch (e) {
      notify(
        "error",
        e.message === "INVALID_URL" ? t("imp_err_url")
          : e.message === "NOT_PUBLIC" ? t("imp_err_public")
          : t("imp_err_generic", { msg: e.message })
      );
    }
    setLoadingSheet(false);
  }

  async function doImport() {
    if (!prepared.list.length) return notify("error", t("imp_nothing"));
    setBusy(true);
    try {
      await insertParticipants(supabase, prepared.list);
      notify("success", t("imp_done", { n: prepared.list.length }));
      setText("");
      setGrid(null);
      onDone();
    } catch (e) {
      notify("error", t("imp_err_generic", { msg: e.message }));
    }
    setBusy(false);
  }

  const colOptions = (withNone) => (
    <>
      {withNone && <option value={-1}>{t("imp_col_none")}</option>}
      {(grid?.[0] ?? []).map((c, i) => (
        <option key={i} value={i}>{c.trim() ? `${i + 1}. ${c}` : t("imp_col", { n: i + 1 })}</option>
      ))}
    </>
  );
  const setCol = (key) => (e) => setCols((c) => ({ ...c, [key]: Number(e.target.value) }));

  const hasData = mode === "paste" ? text.trim() : grid;

  return (
    <div className="ld-import">
      <h3>{t("imp_title")}</h3>
      <div className="ld-seg" role="tablist">
        {["paste", "sheet"].map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m}
            className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
            {t(m === "paste" ? "imp_tab_paste" : "imp_tab_sheet")}
          </button>
        ))}
      </div>

      {mode === "paste" ? (
        <label className="ld-field">
          <span>{t("imp_paste_label")}</span>
          <textarea className="ld-input ld-textarea" rows={7} value={text} onChange={(e) => setText(e.target.value)} />
          <small className="ld-muted">{t("imp_paste_hint")}</small>
        </label>
      ) : (
        <>
          <label className="ld-field">
            <span>{t("imp_sheet_label")}</span>
            <div className="ld-sound">
              <input className="ld-input" placeholder="https://docs.google.com/spreadsheets/d/…"
                value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} />
              <button type="button" className="ld-btn" onClick={loadSheet} disabled={!sheetUrl.trim() || loadingSheet}>
                {loadingSheet ? t("common_loading") : t("imp_fetch")}
              </button>
            </div>
            <small className="ld-muted">{t("imp_sheet_hint")}</small>
          </label>

          {grid && (
            <div className="ld-form">
              <label className="ld-check">
                <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />
                {t("imp_header_row")}
              </label>
              <label className="ld-field">
                <span>{t("imp_col_name")}</span>
                <select className="ld-input" value={cols.name} onChange={setCol("name")}>{colOptions(false)}</select>
              </label>
              <label className="ld-field">
                <span>{t("imp_col_ticket")}</span>
                <select className="ld-input" value={cols.ticket} onChange={setCol("ticket")}>{colOptions(true)}</select>
              </label>
              <label className="ld-field">
                <span>{t("imp_col_contact")}</span>
                <select className="ld-input" value={cols.contact} onChange={setCol("contact")}>{colOptions(true)}</select>
              </label>
            </div>
          )}
        </>
      )}

      {hasData && (
        <div className="ld-import-result">
          <p className="ld-muted">
            {t("imp_summary", { total: prepared.total, dup: prepared.duplicates, n: prepared.list.length })}
          </p>
          {prepared.list.length > 0 && (
            <div className="ld-scroll">
              <table className="ld-table ld-table-compact">
                <thead>
                  <tr><th>{t("pt_name")}</th><th>{t("pt_ticket")}</th><th>{t("pt_contact")}</th></tr>
                </thead>
                <tbody>
                  {prepared.list.slice(0, 8).map((r, i) => (
                    <tr key={i}><td>{r.full_name}</td><td>{r.ticket_code}</td><td className="ld-muted">{r.contact_info}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button type="button" className="ld-btn ld-btn-primary" onClick={doImport}
            disabled={busy || !prepared.list.length}>
            {busy ? t("imp_importing") : t("imp_confirm", { n: prepared.list.length })}
          </button>
        </div>
      )}
    </div>
  );
}
