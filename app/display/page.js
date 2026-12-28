"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient"; // ถ้า export แบบ default ให้ใช้ import supabase from ...

export default function DisplayPage() {
  // ---------- state ----------
  const [prizes, setPrizes] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [logs, setLogs] = useState([]); // ผู้ชนะล่าสุด
  const [prizeId, setPrizeId] = useState("");
  const [spinning, setSpinning] = useState(false);
  const [shown, setShown] = useState("พร้อมสุ่ม"); // ชื่อที่วิ่งบนจอระหว่างสุ่ม
  const [winner, setWinner] = useState(null); // ผลสุ่มจริงจากฐานข้อมูล
  const [msg, setMsg] = useState("");

  // ---------- โหลดข้อมูล ----------
  async function loadAll() {
    const [p, a, l] = await Promise.all([
      supabase.from("prizes").select("*").order("created_at"),
      supabase.from("participants").select("*"),
      supabase
        .from("draw_logs")
        .select("id, drawn_at, participants(full_name), prizes(title)")
        .order("drawn_at", { ascending: false })
        .limit(5),
    ]);
    const err = p.error || a.error || l.error;
    if (err) return setMsg(err.message);
    setPrizes(p.data);
    setParticipants(a.data);
    setLogs(l.data);
    // เลือกรางวัลแรกที่ยังเหลือเป็นค่าเริ่มต้น
    setPrizeId((cur) => cur || p.data.find((x) => x.remaining_quantity > 0)?.id || "");
  }

  useEffect(() => {
    loadAll();
  }, []);

  const pool = participants.filter((p) => !p.is_won); // คนที่ยังมีสิทธิ์
  const prize = prizes.find((p) => p.id === prizeId);

  // ---------- สุ่มรางวัล ----------
  async function draw() {
    setMsg("");
    setWinner(null);

    // ตรวจสอบก่อนสุ่ม (เหมือนเช็ก stock ในหน้า POS)
    if (!prize) return setMsg("กรุณาเลือกรางวัล");
    if (prize.remaining_quantity <= 0) return setMsg("รางวัลนี้หมดแล้ว");
    if (pool.length === 0) return setMsg("ไม่มีผู้เข้าร่วมที่ยังไม่ได้รางวัล");

    setSpinning(true);

    // ให้ชื่อวิ่งสลับบนจอ เพื่อสร้างบรรยากาศ (ผลจริงมาจากฐานข้อมูล)
    const timer = setInterval(() => {
      setShown(pool[Math.floor(Math.random() * pool.length)].full_name);
    }, 70);

    // เรียกฟังก์ชันสุ่มใน Postgres พร้อมหน่วงอย่างน้อย 3.5 วินาที
    const [{ data, error }] = await Promise.all([
      supabase.rpc("draw_prize", { p_prize_id: prizeId }),
      new Promise((r) => setTimeout(r, 3500)),
    ]);

    clearInterval(timer);
    setSpinning(false);

    if (error) {
      setShown("พร้อมสุ่ม");
      const known = {
        PRIZE_EMPTY: "รางวัลนี้หมดแล้ว",
        NO_PARTICIPANTS: "ไม่มีผู้เข้าร่วมที่ยังไม่ได้รางวัล",
        PRIZE_NOT_FOUND: "ไม่พบรางวัลนี้",
      };
      const key = Object.keys(known).find((k) => error.message.includes(k));
      return setMsg(key ? known[key] : error.message);
    }

    setWinner(data[0]);
    setShown(data[0].out_full_name);
    loadAll(); // อัปเดตจำนวนคงเหลือและรายชื่อผู้ชนะ
  }

  // ---------- เต็มจอ ----------
  function fullscreen() {
    document.documentElement.requestFullscreen?.();
  }

  // ---------- ส่วนแสดงผล ----------
  return (
    <main style={s.page}>
      {/* animation ตอนประกาศผู้ชนะ */}
      <style>{`
        @keyframes pop { 0% { transform: scale(.6); opacity: 0 } 70% { transform: scale(1.08) } 100% { transform: scale(1); opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important } }
      `}</style>

      {/* แถบควบคุม (ผู้จัดงานใช้) */}
      <div style={s.bar}>
        <select
          style={s.select}
          value={prizeId}
          onChange={(e) => setPrizeId(e.target.value)}
          disabled={spinning}
        >
          {prizes.map((p) => (
            <option key={p.id} value={p.id} disabled={p.remaining_quantity <= 0}>
              {p.title} (เหลือ {p.remaining_quantity})
            </option>
          ))}
        </select>
        <button style={s.btnMain} onClick={draw} disabled={spinning || !prizeId}>
          {spinning ? "กำลังสุ่ม..." : "สุ่มเลย"}
        </button>
        <button style={s.btnGhost} onClick={fullscreen}>เต็มจอ</button>
      </div>

      {/* เวทีหลัก */}
      <section style={s.stage}>
        <p style={s.prize}>{prize ? prize.title : "—"}</p>
        {prize?.description && <p style={s.desc}>{prize.description}</p>}

        <div
          key={winner ? winner.out_participant_id : "idle"}
          style={{
            ...s.name,
            color: winner ? "#ffd54a" : "#fffbf0",
            animation: winner ? "pop .6s ease-out" : "none",
          }}
        >
          {shown}
        </div>

        {winner && <p style={s.ticket}>บัตรหมายเลข {winner.out_ticket_code}</p>}
        {msg && <p style={s.error}>{msg}</p>}
        <p style={s.muted}>
          ผู้มีสิทธิ์ที่เหลือ {pool.length} คน
        </p>
      </section>

      {/* ผู้ชนะล่าสุด */}
      <section style={s.footer}>
        <strong>ผู้โชคดีล่าสุด</strong>
        {logs.length === 0 && <span style={s.muted}> ยังไม่มี</span>}
        <ul style={s.list}>
          {logs.map((l) => (
            <li key={l.id}>
              {l.participants?.full_name} — {l.prizes?.title}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

// ---------- style (ออกแบบให้อ่านง่ายบนจอใหญ่) ----------
const s = {
  page: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    background: "#161a33",
    color: "#fffbf0",
    fontFamily: "sans-serif",
  },
  bar: { display: "flex", gap: 12, padding: 16, justifyContent: "center" },
  select: { padding: "10px 14px", fontSize: 18, borderRadius: 6, minWidth: 260 },
  btnMain: {
    padding: "10px 28px",
    fontSize: 18,
    background: "#e4405f",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
  },
  btnGhost: {
    padding: "10px 18px",
    fontSize: 16,
    background: "transparent",
    color: "#fffbf0",
    border: "1px solid #fffbf066",
    borderRadius: 6,
    cursor: "pointer",
  },
  stage: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: 24,
  },
  prize: { fontSize: "clamp(28px, 4vw, 56px)", margin: 0 },
  desc: { fontSize: "clamp(16px, 2vw, 28px)", opacity: 0.7, margin: "4px 0 0" },
  name: {
    fontSize: "clamp(48px, 10vw, 160px)",
    fontWeight: 700,
    margin: "32px 0 8px",
    lineHeight: 1.1,
  },
  ticket: { fontSize: "clamp(20px, 2.5vw, 36px)", margin: 0 },
  error: { color: "#ff9aa9", fontSize: 24 },
  muted: { opacity: 0.6, fontSize: 18 },
  footer: { padding: "12px 24px 24px", fontSize: 18 },
  list: { listStyle: "none", display: "flex", gap: 24, flexWrap: "wrap", padding: 0, margin: "8px 0 0" },
};
