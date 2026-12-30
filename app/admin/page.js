// ===== PATH: app/admin/page.js  [สร้างใหม่] =====
"use client";

import "./admin.css";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useLang } from "@/lib/lang";
import { useEvent } from "@/lib/useEvent";
import LangSwitch from "@/components/LangSwitch";
import Modal from "@/components/admin/Modal";
import EventSettings from "@/components/admin/EventSettings";
import ParticipantsPanel from "@/components/admin/ParticipantsPanel";
import PrizesPanel from "@/components/admin/PrizesPanel";
import HistoryPanel from "@/components/admin/HistoryPanel";

const TABS = ["event", "participants", "prizes", "history"];
const RESET_WORD = "RESET"; // ต้องพิมพ์คำนี้เพื่อยืนยันการรีเซ็ต

export default function AdminPage() {
  const { t } = useLang();
  const { event, missing, reload } = useEvent();
  const [tab, setTab] = useState("participants");
  const [stats, setStats] = useState({ total: 0, won: 0, left: 0, all: 0, logs: 0 });
  const [toast, setToast] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState("");
  const [busy, setBusy] = useState(false);

  const notify = useCallback((type, text) => setToast({ type, text }), []);

  // เปิดแท็บตาม #hash (เช่น /admin#history)
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (TABS.includes(h)) setTab(h);
  }, []);

  function goTab(key) {
    setTab(key);
    window.history.replaceState(null, "", `#${key}`);
  }

  // แจ้งเตือนหายเองใน 4 วินาที
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // ตัวเลขสรุปด้านบน
  const loadStats = useCallback(async () => {
    const [a, b, c, d] = await Promise.all([
      supabase.from("participants").select("id", { count: "exact", head: true }),
      supabase.from("participants").select("id", { count: "exact", head: true }).eq("is_won", true),
      supabase.from("prizes").select("total_quantity, remaining_quantity"),
      supabase.from("draw_logs").select("id", { count: "exact", head: true }),
    ]);
    const err = a.error || b.error || c.error || d.error;
    if (err) return notify("error", err.message);
    setStats({
      total: a.count ?? 0,
      won: b.count ?? 0,
      left: c.data.reduce((n, p) => n + Math.max(0, p.remaining_quantity), 0),
      all: c.data.reduce((n, p) => n + p.total_quantity, 0),
      logs: d.count ?? 0,
    });
  }, [notify]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  function closeReset() {
    setResetOpen(false);
    setResetText("");
  }

  // รีเซ็ตผลรางวัล: เรียกฟังก์ชัน reset_draw ใน Postgres ให้ทำพร้อมกันทั้งหมด
  async function doReset() {
    setBusy(true);
    const { error } = await supabase.rpc("reset_draw");
    setBusy(false);
    if (error) {
      return notify(
        "error",
        error.code === "PGRST202" ? t("err_run_sql") : t("err_generic", { msg: error.message })
      );
    }
    closeReset();
    notify("success", t("rs_done"));
    loadStats();
    setTab((x) => x); // ให้แผงที่เปิดอยู่โหลดข้อมูลใหม่
    setTimeout(() => window.location.reload(), 900);
  }

  return (
    <main className="ld">
      <header className="ld-head">
        <div>
          <h1>{event.title}</h1>
          <p className="ld-sub">{event.subtitle || t("admin_sub")}</p>
        </div>
        <div className="ld-actions">
          <LangSwitch />
          <a className="ld-btn ld-btn-primary" href="/draw">{t("btn_open_draw")}</a>
          <button className="ld-btn ld-btn-ghost-danger" onClick={() => setResetOpen(true)}>
            {t("btn_reset")}
          </button>
        </div>
      </header>

      <section className="ld-stats">
        <div className="ld-stat"><span>{t("stat_total")}</span><strong>{stats.total}</strong></div>
        <div className="ld-stat"><span>{t("stat_waiting")}</span><strong>{stats.total - stats.won}</strong></div>
        <div className="ld-stat"><span>{t("stat_won")}</span><strong>{stats.won}</strong></div>
        <div className="ld-stat"><span>{t("stat_prizes_left")}</span><strong>{stats.left}/{stats.all}</strong></div>
      </section>

      <div className="ld-tabs" role="tablist">
        {TABS.map((key) => (
          <button key={key} role="tab" aria-selected={tab === key}
            className={`ld-tab ${tab === key ? "on" : ""}`} onClick={() => goTab(key)}>
            {t(`tab_${key}`)}
          </button>
        ))}
      </div>

      {tab === "event" && <EventSettings event={event} missing={missing} reload={reload} notify={notify} />}
      {tab === "participants" && <ParticipantsPanel notify={notify} onChange={loadStats} />}
      {tab === "prizes" && <PrizesPanel notify={notify} onChange={loadStats} />}
      {tab === "history" && <HistoryPanel notify={notify} onChange={loadStats} />}

      {resetOpen && (
        <Modal title={t("rs_title")} onClose={closeReset}>
          <p>{t("rs_body")}</p>
          <ul className="ld-list">
            <li>{t("rs_i1", { n: stats.won })}</li>
            <li>{t("rs_i2")}</li>
            <li>{t("rs_i3", { n: stats.logs })}</li>
          </ul>
          <label className="ld-field">
            <span>{t("rs_type", { word: RESET_WORD })}</span>
            <input className="ld-input" autoFocus autoComplete="off" value={resetText}
              onChange={(e) => setResetText(e.target.value)} />
          </label>
          <div className="ld-modal-actions">
            <button className="ld-btn" onClick={closeReset}>{t("common_cancel")}</button>
            <button className="ld-btn ld-btn-danger" onClick={doReset}
              disabled={busy || resetText.trim().toUpperCase() !== RESET_WORD}>
              {busy ? t("rs_doing") : t("rs_btn")}
            </button>
          </div>
        </Modal>
      )}

      {toast && <div className={`ld-toast ${toast.type}`} role="status">{toast.text}</div>}
    </main>
  );
}
