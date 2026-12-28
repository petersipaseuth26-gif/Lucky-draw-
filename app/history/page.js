"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient"; // ถ้า export แบบ default ให้ใช้ import supabase from ...

export default function HistoryPage() {
  // ---------- state ----------
  const [logs, setLogs] = useState([]);
  const [prizes, setPrizes] = useState([]);
  const [filterPrize, setFilterPrize] = useState(""); // "" = ทุกรางวัล
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  // ---------- โหลดข้อมูล ----------
  async function loadAll() {
    setLoading(true);
    setMsg("");
    const [l, p] = await Promise.all([
      // ดึงประวัติ พร้อมชื่อผู้ชนะและชื่อรางวัลจากตารางที่เชื่อมกัน
      supabase
        .from("draw_logs")
        .select("id, prize_id, drawn_at, participants(full_name, ticket_code), prizes(title)")
        .order("drawn_at", { ascending: false }),
      supabase.from("prizes").select("id, title, total_quantity, remaining_quantity").order("created_at"),
    ]);
    setLoading(false);
    const err = l.error || p.error;
    if (err) return setMsg(err.message);
    setLogs(l.data);
    setPrizes(p.data);
  }

  useEffect(() => {
    loadAll();
  }, []);

  // ---------- กรองข้อมูลตามรางวัลและคำค้นหา ----------
  const keyword = search.trim().toLowerCase();
  const shown = logs.filter((l) => {
    if (filterPrize && l.prize_id !== filterPrize) return false;
    if (!keyword) return true;
    const name = l.participants?.full_name?.toLowerCase() ?? "";
    const code = l.participants?.ticket_code?.toLowerCase() ?? "";
    return name.includes(keyword) || code.includes(keyword);
  });

  // ---------- ส่วนแสดงผล ----------
  return (
    <main style={s.page}>
      <div style={s.head}>
        <h1 style={{ margin: 0 }}>ประวัติการจับรางวัล</h1>
        <button style={s.btn} onClick={loadAll} disabled={loading}>
          {loading ? "กำลังโหลด..." : "รีเฟรช"}
        </button>
      </div>

      {msg && <p style={s.error}>{msg}</p>}

      {/* สรุปรายรางวัล: จับไปแล้ว / ทั้งหมด (กดเพื่อกรอง) */}
      <section style={s.summary}>
        {prizes.map((p) => {
          const drawn = p.total_quantity - p.remaining_quantity;
          const active = filterPrize === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setFilterPrize(active ? "" : p.id)}
              style={{ ...s.card, ...(active ? s.cardActive : {}) }}
            >
              <span style={s.cardTitle}>{p.title}</span>
              <strong style={{ fontSize: 24 }}>
                {drawn}/{p.total_quantity}
              </strong>
              <span style={s.muted}>
                {p.remaining_quantity === 0 ? "ครบแล้ว" : `เหลือ ${p.remaining_quantity}`}
              </span>
            </button>
          );
        })}
      </section>

      {/* ตัวกรอง */}
      <div style={s.row}>
        <select
          style={s.input}
          value={filterPrize}
          onChange={(e) => setFilterPrize(e.target.value)}
        >
          <option value="">ทุกรางวัล</option>
          {prizes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <input
          style={{ ...s.input, flex: 2 }}
          placeholder="ค้นหาชื่อหรือรหัสบัตร"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <p style={s.muted}>
        แสดง {shown.length} จาก {logs.length} รายการ
      </p>

      {/* ตารางประวัติ */}
      <table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>ลำดับ</th>
            <th style={s.th}>รางวัล</th>
            <th style={s.th}>ผู้โชคดี</th>
            <th style={s.th}>รหัสบัตร</th>
            <th style={s.th}>เวลา</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((l, i) => (
            <tr key={l.id}>
              <td style={s.td}>{shown.length - i}</td>
              <td style={s.td}>{l.prizes?.title}</td>
              <td style={s.td}>
                <strong>{l.participants?.full_name}</strong>
              </td>
              <td style={s.td}>{l.participants?.ticket_code}</td>
              <td style={s.td}>{new Date(l.drawn_at).toLocaleString("th-TH")}</td>
            </tr>
          ))}
          {!loading && shown.length === 0 && (
            <tr>
              <td style={{ ...s.td, textAlign: "center", color: "#777" }} colSpan={5}>
                {logs.length === 0 ? "ยังไม่มีการจับรางวัล" : "ไม่พบรายการที่ตรงกับตัวกรอง"}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </main>
  );
}

// ---------- style พื้นฐาน ----------
const s = {
  page: { maxWidth: 900, margin: "0 auto", padding: 24, fontFamily: "sans-serif" },
  head: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  summary: { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
    minWidth: 150,
    padding: 12,
    textAlign: "left",
    background: "#fff",
    border: "1px solid #ddd",
    borderRadius: 8,
    cursor: "pointer",
  },
  cardActive: { borderColor: "#e4405f", background: "#fff1f4" },
  cardTitle: { fontSize: 14, color: "#444" },
  row: { display: "flex", gap: 8, marginBottom: 8 },
  input: { padding: 8, border: "1px solid #bbb", borderRadius: 4, flex: 1, minWidth: 0 },
  btn: { padding: "8px 14px", cursor: "pointer" },
  table: { width: "100%", borderCollapse: "collapse" },
  th: { textAlign: "left", borderBottom: "2px solid #ddd", padding: 8 },
  td: { borderBottom: "1px solid #eee", padding: 8 },
  error: { color: "#c00" },
  muted: { color: "#777", fontSize: 14 },
};
