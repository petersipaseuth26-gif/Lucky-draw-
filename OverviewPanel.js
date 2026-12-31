"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Gift } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { fetchAll } from "@/lib/db";
import { useLang } from "@/lib/lang";
import { Bars, Donut, SegBar } from "@/components/admin/charts";

const COLORS = ["#34c785", "#2f5bff", "#ff5fa2", "#ff9a52", "#8b5cf6"];
const COVERS = [
  "linear-gradient(135deg,#dbe7ff,#b4c6ff)",
  "linear-gradient(135deg,#ffe3ef,#ffc0d8)",
  "linear-gradient(135deg,#d9f6e8,#a9ebcc)",
  "linear-gradient(135deg,#ffeedd,#ffd2a8)",
];
const LOCALE = { lo: "lo-LA", th: "th-TH", en: "en-US" };

// หน้าภาพรวมแบบแดชบอร์ด: ผลการจับรางวัล / รางวัล / สถานะผู้เข้าร่วม / ผู้โชคดีล่าสุด / ความคืบหน้ารางวัล
export default function OverviewPanel({ stats, notify, goTab }) {
  const { t, lang } = useLang();
  const [prizes, setPrizes] = useState([]);
  const [logs, setLogs] = useState([]);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await supabase.from("prizes").select("*").order("created_at");
      if (p.error) throw p.error;
      const l = await fetchAll(() =>
        supabase
          .from("draw_logs")
          .select("id, drawn_at, status, participant_id, participants(full_name), prizes(title)")
          .order("drawn_at", { ascending: false })
          .order("id")
      );
      setPrizes(p.data);
      setLogs(l);
    } catch (e) {
      notify("error", e.message);
    }
    setReady(true);
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const claimed = useMemo(() => logs.filter((l) => l.status !== "forfeited"), [logs]);

  // จำนวนผู้ชนะต่อวัน ย้อนหลัง 7 วัน
  const days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      out.push({ key: d.toDateString(), label: d.toLocaleDateString(LOCALE[lang], { weekday: "short" }), value: 0 });
    }
    for (const l of claimed) {
      const hit = out.find((x) => x.key === new Date(l.drawn_at).toDateString());
      if (hit) hit.value++;
    }
    return out;
  }, [claimed, lang]);

  // สถานะผู้เข้าร่วม (นับเป็นคน ไม่ใช่นับครั้ง)
  const people = useMemo(() => {
    const won = new Set(claimed.map((l) => l.participant_id));
    const off = new Set(logs.filter((l) => l.status === "forfeited" && !won.has(l.participant_id)).map((l) => l.participant_id));
    return { won: won.size, off: off.size, wait: Math.max(0, stats.total - won.size - off.size) };
  }, [claimed, logs, stats.total]);

  const pct = (n) => (stats.total > 0 ? Math.round((n / stats.total) * 100) : 0);
  const parts = [
    { key: "wait", label: t("pt_wait"), value: people.wait, color: "#ff5fa2" },
    { key: "won", label: t("pt_won"), value: people.won, color: "#34c785" },
    { key: "off", label: t("hs_forfeited"), value: people.off, color: "#c5cad6" },
  ];
  const time = (iso) => new Date(iso).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="ov-grid">
      {/* ผลการจับรางวัล */}
      <section className="ld-card ov-draws">
        <div className="ov-head"><h2>{t("ov_draws")}</h2></div>
        <div className="ov-big">{claimed.length}</div>
        <div className="ov-sub">
          <span className="ld-chip up">{t("ov_today", { n: days[6].value })}</span>
          <span className="ld-muted">{t("ov_total_winners")}</span>
        </div>
        <Bars data={days} />
      </section>

      {/* ภาพรวมรางวัล */}
      <section className="ld-card ov-prizes">
        <div className="ov-head">
          <h2>{t("ov_prizes")}</h2>
          <button className="ld-btn ld-btn-sm" onClick={() => goTab("prizes")}>{t("ov_manage")}</button>
        </div>
        {prizes.length === 0 && ready ? (
          <p className="ld-empty">{t("pz_empty")}</p>
        ) : (
          <div className="ov-tiles">
            {prizes.map((p, i) => {
              const out = p.remaining_quantity <= 0;
              return (
                <article className="ov-tile" key={p.id}>
                  <div className="ov-cover" style={{ background: COVERS[i % COVERS.length] }}>
                    <span className={`ov-flag ${out ? "off" : "on"}`}>{out ? t("pz_out") : t("ov_available")}</span>
                    <Gift size={44} strokeWidth={1.6} />
                  </div>
                  <h3>{p.title}</h3>
                  <p className="ld-muted ov-desc">{p.description || "\u00A0"}</p>
                  <div className="ov-tile-foot">
                    <strong>{Math.max(0, p.remaining_quantity)}<small>/{p.total_quantity}</small></strong>
                    <button className="ld-btn ld-btn-dark ld-btn-sm" onClick={() => goTab("prizes")}>
                      {t("ov_manage")} <ArrowUpRight size={15} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* สถานะผู้เข้าร่วม */}
      <section className="ld-card ov-status">
        <div className="ov-head"><h2>{t("ov_status")}</h2></div>
        <div className="ov-status-body">
          <Donut parts={parts} size={190} stroke={26}>
            <strong>{stats.total}</strong>
            <span>{t("ov_people")}</span>
          </Donut>
          <ul className="ov-legend">
            {parts.map((p) => (
              <li key={p.key}>
                <i style={{ background: p.color }} />
                <span>{p.label}</span>
                <strong>{pct(p.value)}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ผู้โชคดีล่าสุด */}
      <section className="ld-card ov-recent">
        <div className="ov-head">
          <h2>{t("ov_recent")}</h2>
          <button className="ld-btn ld-btn-sm" onClick={() => goTab("history")}>{t("tab_history")}</button>
        </div>
        {claimed.length === 0 ? (
          <p className="ld-empty">{ready ? t("ov_none") : t("common_loading")}</p>
        ) : (
          <ul className="ov-people">
            {claimed.slice(0, 6).map((l, i) => (
              <li key={l.id}>
                <span className="ov-avatar" style={{ background: COVERS[i % COVERS.length] }}>
                  {[...(l.participants?.full_name || "?")][0]}
                </span>
                <div>
                  <strong>{l.participants?.full_name}</strong>
                  <small className="ld-muted">{l.prizes?.title}</small>
                </div>
                <time className="ld-muted">{time(l.drawn_at)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ความคืบหน้ารางวัล */}
      <section className="ld-card ov-progress">
        <div className="ov-head"><h2>{t("ov_progress")}</h2></div>
        {prizes.length === 0 ? (
          <p className="ld-empty">{ready ? t("ov_none") : t("common_loading")}</p>
        ) : (
          prizes.slice(0, 5).map((p, i) => {
            const given = Math.max(0, p.total_quantity - p.remaining_quantity);
            return (
              <div className="ov-row" key={p.id}>
                <div className="ov-row-head">
                  <strong>{p.title}</strong>
                  <span>{given}/{p.total_quantity}</span>
                </div>
                <SegBar value={given} max={p.total_quantity} color={COLORS[i % COLORS.length]} />
                <div className="ov-row-foot ld-muted">
                  <span><i style={{ background: COLORS[i % COLORS.length] }} />{t("ov_given")}</span>
                  <span>{t("pz_units", { n: Math.max(0, p.remaining_quantity) })}</span>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
