"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient"; // ถ้า export แบบ default ให้ใช้ import supabase from ...

// หน้าควบคุมสำหรับผู้จัดงาน: กดสุ่มที่นี่ แล้วจอโปรเจกเตอร์ (/display) แสดงผลตาม
const CHANNEL = "lucky-draw"; // ต้องตรงกับหน้า /display
const SPIN_MS = 3500; // ระยะเวลาที่ชื่อวิ่งบนจอก่อนประกาศผล

export default function ControlPage() {
  const [prizes, setPrizes] = useState([]);
  const [waiting, setWaiting] = useState(0); // จำนวนคนที่ยังไม่ได้รางวัล
  const [prizeId, setPrizeId] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [last, setLast] = useState(null); // ผลล่าสุด
  const [msg, setMsg] = useState("");
  const channelRef = useRef(null);

  // ---------- โหลดรางวัลและจำนวนผู้มีสิทธิ์ ----------
  async function loadAll() {
    const [p, c] = await Promise.all([
      supabase.from("prizes").select("*").order("created_at"),
      supabase
        .from("participants")
        .select("id", { count: "exact", head: true })
        .eq("is_won", false),
    ]);
    const err = p.error || c.error;
    if (err) return setMsg(err.message);
    setPrizes(p.data);
    setWaiting(c.count ?? 0);
    setPrizeId((cur) => cur || p.data.find((x) => x.remaining_quantity > 0)?.id || "");
  }

  // ---------- เชื่อมต่อช่องสัญญาณไปยังจอแสดงผล ----------
  useEffect(() => {
    loadAll();
    const ch = supabase
      .channel(CHANNEL)
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    channelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const send = (event, payload) =>
    channelRef.current?.send({ type: "broadcast", event, payload });

  // ---------- สุ่มรางวัล ----------
  async function draw() {
    setMsg("");
    const prize = prizes.find((p) => p.id === prizeId);
    if (!prize) return setMsg("กรุณาเลือกรางวัล");
    if (prize.remaining_quantity <= 0) return setMsg("รางวัลนี้หมดแล้ว");
    if (waiting === 0) return setMsg("ไม่มีผู้เข้าร่วมที่ยังไม่ได้รางวัล");

    setDrawing(true);
    const info = { prizeTitle: prize.title, prizeDescription: prize.description };
    send("spin", info); // 1) สั่งจอให้ชื่อเริ่มวิ่ง

    // 2) สุ่มจริงในฐานข้อมูล พร้อมรออย่างน้อย SPIN_MS ให้ชื่อวิ่งครบเวลา
    const [{ data, error }] = await Promise.all([
      supabase.rpc("draw_prize", { p_prize_id: prizeId }),
      new Promise((r) => setTimeout(r, SPIN_MS)),
    ]);
    setDrawing(false);

    if (error) {
      send("reset", {}); // ให้จอกลับสู่สถานะรอ
      const known = {
        PRIZE_EMPTY: "รางวัลนี้หมดแล้ว",
        NO_PARTICIPANTS: "ไม่มีผู้เข้าร่วมที่ยังไม่ได้รางวัล",
        PRIZE_NOT_FOUND: "ไม่พบรางวัลนี้",
      };
      const key = Object.keys(known).find((k) => error.message.includes(k));
      return setMsg(key ? known[key] : error.message);
    }

    // 3) ประกาศผู้ชนะขึ้นจอ
    const w = data[0];
    const result = { ...info, name: w.out_full_name, ticket: w.out_ticket_code };
    setLast(result);
    send("winner", result);
    loadAll();
  }

  const noSignal = !connected && "จอแสดงผลอาจไม่ได้รับสัญญาณ (ยังเชื่อมต่อไม่สำเร็จ)";

  return (
    <main style={s.page}>
      <div style={s.head}>
        <h1 style={{ margin: 0 }}>แผงควบคุมการสุ่ม</h1>
        <a href="/display" target="_blank" rel="noreferrer" style={s.link}>
          เปิดหน้าจอแสดงผล
        </a>
      </div>

      <p style={connected ? s.ok : s.warn}>
        {connected ? "เชื่อมต่อช่องสัญญาณแล้ว" : "กำลังเชื่อมต่อ…"}
      </p>
      {msg && <p style={s.error}>{msg}</p>}

      <section style={s.card}>
        <p style={s.muted}>ผู้เข้าร่วมที่ยังไม่ได้รางวัล: {waiting} คน</p>
        <select
          style={s.input}
          value={prizeId}
          onChange={(e) => setPrizeId(e.target.value)}
          disabled={drawing}
        >
          {prizes.map((p) => (
            <option key={p.id} value={p.id} disabled={p.remaining_quantity <= 0}>
              {p.title} (เหลือ {p.remaining_quantity})
            </option>
          ))}
        </select>
        <button style={s.btnMain} onClick={draw} disabled={drawing || !prizeId}>
          {drawing ? "กำลังสุ่ม…" : "สุ่มเลย"}
        </button>
        {noSignal && <p style={s.warn}>{noSignal}</p>}
      </section>

      {last && (
        <section style={s.card}>
          <p style={s.muted}>ผลล่าสุด · {last.prizeTitle}</p>
          <p style={{ fontSize: 28, fontWeight: 700, margin: "4px 0" }}>{last.name}</p>
          <p style={s.muted}>บัตรหมายเลข {last.ticket}</p>
          {/* ใช้เมื่อเปิดหน้าจอแสดงผลช้า หรือรีเฟรชหน้าจอไป */}
          <button style={s.btn} onClick={() => send("winner", last)}>
            ส่งผลนี้ขึ้นจออีกครั้ง
          </button>
        </section>
      )}

      <p style={s.muted}>
        <a href="/" style={s.link}>จัดการรางวัลและผู้เข้าร่วม</a> ·{" "}
        <a href="/history" style={s.link}>ประวัติ</a>
      </p>
    </main>
  );
}

// ---------- style พื้นฐาน ----------
const s = {
  page: { maxWidth: 560, margin: "0 auto", padding: 24, fontFamily: "sans-serif" },
  head: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 },
  card: { border: "1px solid #ddd", borderRadius: 8, padding: 16, margin: "16px 0", display: "flex", flexDirection: "column", gap: 12 },
  input: { padding: 12, fontSize: 16, border: "1px solid #bbb", borderRadius: 4 },
  btn: { padding: "10px 14px", cursor: "pointer", alignSelf: "flex-start" },
  btnMain: { padding: "16px 24px", fontSize: 20, background: "#e4405f", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" },
  link: { color: "#1a56db" },
  ok: { color: "#157f3b", fontSize: 14, margin: "8px 0" },
  warn: { color: "#a15c00", fontSize: 14, margin: "8px 0" },
  error: { color: "#c00" },
  muted: { color: "#777", fontSize: 14, margin: 0 },
};
