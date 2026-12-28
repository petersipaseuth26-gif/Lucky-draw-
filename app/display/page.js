"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient"; // ถ้า export แบบ default ให้ใช้ import supabase from ...
import { unlockAudio, playTick, playWin, launchConfetti } from "@/lib/effects";

// หน้าจอแสดงผลสำหรับโปรเจกเตอร์: ไม่มีปุ่มควบคุม ฟังคำสั่งจากหน้า /control แบบเรียลไทม์
const CHANNEL = "lucky-draw"; // ต้องตรงกับหน้า /control

export default function DisplayPage() {
  const [started, setStarted] = useState(false); // กดเริ่มแล้วหรือยัง (ปลดล็อกเสียง + เต็มจอ)
  const [connected, setConnected] = useState(false);
  const [phase, setPhase] = useState("idle"); // idle | spinning | winner
  const [prize, setPrize] = useState(null);
  const [shown, setShown] = useState("");
  const [winner, setWinner] = useState(null);
  const [history, setHistory] = useState([]); // ผู้ชนะในรอบการใช้งานนี้

  const canvasRef = useRef(null);
  const timerRef = useRef(null);
  const safetyRef = useRef(null);
  const stopConfettiRef = useRef(null);
  const spinIdRef = useRef(0); // ใช้ยกเลิกงานเก่าเมื่อมีคำสั่งใหม่เข้ามา

  useEffect(() => {
    const stopSpin = () => {
      clearInterval(timerRef.current);
      clearTimeout(safetyRef.current);
    };

    // ---- ได้รับคำสั่ง "เริ่มสุ่ม": ให้ชื่อวิ่งสลับบนจอ ----
    async function onSpin(p) {
      stopSpin();
      stopConfettiRef.current?.();
      const id = ++spinIdRef.current;
      setPrize({ title: p.prizeTitle, description: p.prizeDescription });
      setWinner(null);
      setShown("…");
      setPhase("spinning");

      const { data } = await supabase
        .from("participants")
        .select("full_name")
        .eq("is_won", false);
      if (id !== spinIdRef.current) return; // มีคำสั่งใหม่เข้ามาระหว่างโหลดรายชื่อ

      const names = data?.length ? data.map((r) => r.full_name) : ["…"];
      let n = 0;
      timerRef.current = setInterval(() => {
        setShown(names[Math.floor(Math.random() * names.length)]);
        if (n++ % 3 === 0) playTick();
      }, 70);

      // กันจอค้าง: ถ้า 20 วินาทียังไม่มีผล ให้กลับสู่สถานะรอ
      safetyRef.current = setTimeout(() => {
        stopSpin();
        setPhase("idle");
      }, 20000);
    }

    // ---- ได้รับ "ผู้ชนะ": หยุดชื่อ ประกาศ เล่นเสียงและพลุ ----
    function onWinner(p) {
      stopSpin();
      spinIdRef.current++;
      setPrize({ title: p.prizeTitle, description: p.prizeDescription });
      setShown(p.name);
      setWinner({ name: p.name, ticket: p.ticket });
      setPhase("winner");
      setHistory((h) =>
        h[0]?.name === p.name && h[0]?.prize === p.prizeTitle
          ? h // ส่งผลซ้ำ ไม่ต้องเพิ่มรายการ
          : [{ name: p.name, prize: p.prizeTitle }, ...h].slice(0, 4)
      );
      playWin();
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!calm && canvasRef.current) {
        stopConfettiRef.current?.();
        stopConfettiRef.current = launchConfetti(canvasRef.current);
      }
    }

    // ---- สุ่มไม่สำเร็จ: กลับสู่สถานะรอ ----
    function onReset() {
      stopSpin();
      spinIdRef.current++;
      setPhase("idle");
    }

    const ch = supabase
      .channel(CHANNEL)
      .on("broadcast", { event: "spin" }, ({ payload }) => onSpin(payload))
      .on("broadcast", { event: "winner" }, ({ payload }) => onWinner(payload))
      .on("broadcast", { event: "reset" }, () => onReset())
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));

    return () => {
      stopSpin();
      stopConfettiRef.current?.();
      supabase.removeChannel(ch);
    };
  }, []);

  // ---- กดครั้งแรก: ปลดล็อกเสียงและเปิดเต็มจอ ----
  function begin() {
    unlockAudio();
    document.documentElement.requestFullscreen?.()?.catch(() => {});
    setStarted(true);
  }

  return (
    <main className="stage">
      <style>{css}</style>
      <canvas ref={canvasRef} className="confetti" />

      {/* หน้าจอเริ่มต้น: ต้องแตะหนึ่งครั้งเพื่อให้เบราว์เซอร์อนุญาตเสียง */}
      {!started && (
        <button className="start" onClick={begin}>
          <span className="start-title">แตะเพื่อเริ่มแสดงผล</span>
          <span className="start-sub">เปิดเต็มจอและเสียงประกอบ</span>
          <span className="start-status">
            {connected ? "เชื่อมต่อแล้ว" : "กำลังเชื่อมต่อ…"}
          </span>
        </button>
      )}

      <header className="head">
        <p className="prize">{prize?.title ?? "Lucky Draw"}</p>
        {prize?.description && <p className="desc">{prize.description}</p>}
      </header>

      {/* ตั๋วจับรางวัล: ชื่อวิ่งบนตั๋ว เมื่อได้ผู้ชนะตั๋วจะเปลี่ยนเป็นสีทอง */}
      <div
        className={`ticket ${phase}`}
        key={phase === "winner" ? `${winner?.ticket}-${winner?.name}` : "ticket"}
      >
        <div className="ticket-main">
          <div className="name">{phase === "idle" ? "รอเริ่มสุ่ม" : shown}</div>
        </div>
        <div className="ticket-stub">
          <span className="stub-label">บัตรหมายเลข</span>
          <strong className="stub-code">{winner?.ticket ?? "···"}</strong>
        </div>
      </div>

      <footer className="foot">
        {history.length > 0 && (
          <>
            <span className="foot-title">ผู้โชคดีล่าสุด</span>
            <ul>
              {history.map((h, i) => (
                <li key={i}>
                  {h.name} · {h.prize}
                </li>
              ))}
            </ul>
          </>
        )}
      </footer>
    </main>
  );
}

// ---------- style (ออกแบบสำหรับจอใหญ่ ตัวอักษรขยายตามขนาดหน้าจอ) ----------
const css = `
  .stage {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(16px, 3vh, 40px);
    padding: 24px;
    box-sizing: border-box;
    background: #161a33;
    color: #fff6dd;
    font-family: var(--font-kanit), sans-serif;
    overflow: hidden;
  }
  .confetti { position: fixed; inset: 0; pointer-events: none; z-index: 5; }
  .head { text-align: center; }
  .prize { margin: 0; font-size: clamp(32px, 5vw, 84px); font-weight: 700; }
  .desc { margin: 6px 0 0; font-size: clamp(18px, 2.2vw, 36px); opacity: .7; }

  .ticket {
    display: grid;
    grid-template-columns: 1fr clamp(150px, 18vw, 340px);
    width: min(94vw, 1500px);
    background: #fff6dd;
    color: #161a33;
    border-radius: 28px;
    transition: background .4s;
  }
  .ticket.spinning .name { opacity: .8; }
  .ticket.winner { background: #ffd54a; animation: pop .7s ease-out; }
  .ticket-main {
    display: flex; align-items: center; justify-content: center;
    padding: clamp(24px, 5vh, 72px) clamp(16px, 3vw, 56px);
    min-width: 0;
  }
  .name {
    font-size: clamp(44px, 9vw, 150px);
    font-weight: 700;
    line-height: 1.15;
    text-align: center;
    overflow-wrap: anywhere;
  }
  /* ส่วนขาด (stub) ของตั๋ว มีรอยเจาะครึ่งวงกลมบนและล่างตรงเส้นประ */
  .ticket-stub {
    position: relative;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 6px;
    border-left: 4px dashed rgba(22, 26, 51, .3);
    padding: 16px;
  }
  .ticket-stub::before, .ticket-stub::after {
    content: "";
    position: absolute;
    left: -30px;
    width: 56px; height: 56px;
    border-radius: 50%;
    background: #161a33;
  }
  .ticket-stub::before { top: -28px; }
  .ticket-stub::after { bottom: -28px; }
  .stub-label { font-size: clamp(14px, 1.4vw, 24px); opacity: .7; }
  .stub-code { font-size: clamp(32px, 4.5vw, 80px); }

  .foot { min-height: 60px; text-align: center; font-size: clamp(14px, 1.5vw, 24px); opacity: .75; }
  .foot ul { list-style: none; display: flex; gap: 28px; flex-wrap: wrap; justify-content: center; padding: 0; margin: 6px 0 0; }
  .foot-title { font-weight: 600; }

  .start {
    position: fixed; inset: 0; z-index: 10;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
    background: #161a33; color: #fff6dd; border: none; cursor: pointer;
    font-family: var(--font-kanit), sans-serif;
  }
  .start:focus-visible { outline: 4px solid #ffd54a; outline-offset: -12px; }
  .start-title { font-size: clamp(36px, 6vw, 88px); font-weight: 700; }
  .start-sub { font-size: clamp(18px, 2vw, 32px); opacity: .75; }
  .start-status { font-size: 18px; opacity: .5; margin-top: 24px; }

  @keyframes pop {
    0% { transform: scale(.7); opacity: .4; }
    70% { transform: scale(1.05); opacity: 1; }
    100% { transform: scale(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    .ticket.winner { animation: none; }
  }
`;
