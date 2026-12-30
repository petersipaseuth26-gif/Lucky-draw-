// ===== PATH: src/components/admin/HistoryPanel.js  [สร้างใหม่] =====
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useLang } from "@/lib/lang";
import { fetchAll } from "@/lib/db";
import Modal from "@/components/admin/Modal";

// กันสูตรใน Excel: เซลล์ที่ขึ้นต้นด้วย = + - @ จะถูกนำหน้าด้วย '
const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

export default function HistoryPanel({ notify, onChange }) {
  const { t } = useLang();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [forfeit, setForfeit] = useState(null);

  const load = useCallback(async () => {
    try {
      setRows(
        await fetchAll(() =>
          supabase
            .from("draw_logs")
            .select("id, drawn_at, status, participants(full_name, ticket_code, contact_info), prizes(title)")
            .order("drawn_at", { ascending: false })
            .order("id")
        )
      );
    } catch (e) {
      notify("error", e.message);
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  function exportCsv() {
    const head = [t("hs_no"), t("hs_time"), t("hs_prize"), t("hs_winner"), t("hs_ticket"), t("pt_contact"), t("hs_status")];
    const body = rows
      .slice()
      .reverse() // เรียงจากครั้งแรกไปล่าสุด
      .map((l, i) => [
        i + 1,
        new Date(l.drawn_at).toLocaleString(),
        l.prizes?.title,
        l.participants?.full_name,
        l.participants?.ticket_code,
        l.participants?.contact_info,
        l.status === "forfeited" ? t("hs_forfeited") : t("hs_claimed"),
      ]);
    // BOM นำหน้า เพื่อให้ Excel อ่านภาษาไทย/ลาวได้ถูกต้อง
    const csv = "\uFEFF" + [head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, "0");
    a.href = url;
    a.download = `lucky-draw-history-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function doForfeit() {
    const { error } = await supabase.rpc("forfeit_winner", { p_log_id: forfeit.id });
    setForfeit(null);
    if (error) return notify("error", error.message);
    notify("success", t("hs_forfeit_done"));
    load();
    onChange();
  }

  return (
    <section className="ld-card">
      <div className="ld-card-head">
        <span className="ld-muted">{rows.length}</span>
        <button className="ld-btn" onClick={exportCsv} disabled={!rows.length}>{t("hs_export")}</button>
      </div>

      <div className="ld-scroll">
        <table className="ld-table">
          <thead>
            <tr><th>{t("hs_time")}</th><th>{t("hs_prize")}</th><th>{t("hs_winner")}</th><th>{t("hs_ticket")}</th><th>{t("hs_status")}</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id}>
                <td className="ld-muted">{new Date(l.drawn_at).toLocaleString()}</td>
                <td>{l.prizes?.title}</td>
                <td><strong>{l.participants?.full_name}</strong></td>
                <td>{l.participants?.ticket_code}</td>
                <td>
                  <span className={`ld-badge ${l.status === "forfeited" ? "off" : "won"}`}>
                    {l.status === "forfeited" ? t("hs_forfeited") : t("hs_claimed")}
                  </span>
                </td>
                <td className="ld-row-actions">
                  {l.status !== "forfeited" && (
                    <button className="ld-btn ld-btn-sm ld-btn-text-danger" onClick={() => setForfeit(l)}>{t("hs_forfeit")}</button>
                  )}
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="ld-empty">{t("hs_empty")}</td></tr>}
          </tbody>
        </table>
      </div>

      {forfeit && (
        <Modal title={t("hs_forfeit")} onClose={() => setForfeit(null)}>
          <p>{t("hs_forfeit_body", { name: forfeit.participants?.full_name })}</p>
          <div className="ld-modal-actions">
            <button className="ld-btn" onClick={() => setForfeit(null)}>{t("common_cancel")}</button>
            <button className="ld-btn ld-btn-danger" onClick={doForfeit}>{t("hs_forfeit")}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
