// ===== PATH: app/draw/page.js  [สร้างใหม่] =====
"use client";

import "./draw.css";
import { useCallback, useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import {
  Dices, Eye, EyeOff, LayoutDashboard, Maximize, Minus, Plus, Volume2, VolumeX,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { fetchAll } from "@/lib/db";
import { useLang } from "@/lib/lang";
import { useEvent } from "@/lib/useEvent";
import { pickWinners, secureInt, shuffle } from "@/lib/randomizer";
import { playWinSound, setMuted, startSpinSound, unlockAudio } from "@/lib/sound";
import LangSwitch from "@/components/LangSwitch";

// หน้าเวทีสุ่มรางวัล: ผู้จัดกดสุ่มได้เลย และทุกเครื่องที่เปิดหน้านี้ (เช่นจอโปรเจกเตอร์ /draw?view=1) แสดงผลตามแบบเรียลไทม์
const CHANNEL = "lucky-draw";
const SPIN_MS = 3500; // เวลาชื่อวิ่งก่อนประกาศผล
const REDRAW_MS = 2200;
const MAX_BATCH = 50;

function fireConfetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const end = Date.now() + 1800;
  (function frame() {
    confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.8 } });
    confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.8 } });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

export default function DrawPage() {
  const { t } = useLang();
  const { event, reload: reloadEvent } = useEvent();

  const [prizes, setPrizes] = useState([]);
  const [prizeId, setPrizeId] = useState("");
  const [poolCount, setPoolCount] = useState(null);
  const [mode, setMode] = useState("single"); // single | batch
  const [count, setCount] = useState(5);

  const [slots, setSlots] = useState([]); // [{ logId, name, ticket, state: rolling | won | forfeited }]
  const [rollNames, setRollNames] = useState([]);
  const [spinSound, setSpinSound] = useState(false);
  const [stagePrize, setStagePrize] = useState(null); // { id, title, description }
  const [recent, setRecent] = useState([]);

  const [muted, setMutedState] = useState(false);
  const [viewOnly, setViewOnly] = useState(false);
  const [needTap, setNeedTap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [connected, setConnected] = useState(false);
  const [confirmSlot, setConfirmSlot] = useState(null);

  const channelRef = useRef(null);
  const timersRef = useRef([]);
  const sampleRef = useRef([]);
  const slotsRef = useRef([]);
  const eventRef = useRef(event);
  const startRef = useRef(() => {});
  const refreshRef = useRef(() => {});
  const viewOnlyRef = useRef(false);
  eventRef.current = event;
  viewOnlyRef.current = viewOnly;

  const prize = prizes.find((p) => p.id === prizeId);
  const rolling = slots.some((s) => s.state === "rolling");
  const spinning = busy || rolling;

  // ---------------- โหลดข้อมูล ----------------
  const loadPrizes = useCallback(async () => {
    const { data } = await supabase.from("prizes").select("*").order("created_at");
    if (!data) return;
    setPrizes(data);
    setPrizeId((cur) => (data.some((p) => p.id === cur && p.remaining_quantity > 0) ? cur : data.find((p) => p.remaining_quantity > 0)?.id ?? data[0]?.id ?? ""));
  }, []);

  const loadRecent = useCallback(async () => {
    const { data } = await supabase
      .from("draw_logs")
      .select("id, participants(full_name), prizes(title)")
      .eq("status", "claimed")
      .order("drawn_at", { ascending: false })
      .limit(5);
    if (data) setRecent(data);
  }, []);

  refreshRef.current = () => {
    loadPrizes();
    loadRecent();
  };

  useEffect(() => {
    loadPrizes();
    loadRecent();
  }, [loadPrizes, loadRecent]);

  // จำนวนผู้มีสิทธิ์สุ่มของรางวัลที่เลือก
  useEffect(() => {
    if (!prizeId) return setPoolCount(null);
    let live = true;
    supabase
      .rpc("eligible_participants", { p_prize_id: prizeId }, { count: "exact", head: true })
      .then(({ count }) => live && setPoolCount(count ?? 0));
    return () => {
      live = false;
    };
  }, [prizeId, prizes]);

  // ---------------- จับเวลา/เอฟเฟกต์ ----------------
  const later = useCallback((fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);
  const cancelRun = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setSpinSound(false);
  }, []);

  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  // ชื่อวิ่งสลับบนการ์ดที่ยังหมุนอยู่ (สุ่มด้วย Web Crypto เช่นกัน)
  useEffect(() => {
    if (!rolling) return;
    const iv = setInterval(() => {
      const sample = sampleRef.current;
      if (!sample.length) return;
      setRollNames(Array.from({ length: slotsRef.current.length }, () => sample[secureInt(sample.length)]));
    }, 80);
    return () => clearInterval(iv);
  }, [rolling]);

  // เสียงตอนหมุน
  useEffect(() => {
    if (!spinSound) return;
    return startSpinSound(eventRef.current?.spin_sound_url);
  }, [spinSound]);

  // ---------------- แสดงผลบนเวที (ทุกเครื่องใช้ชุดเดียวกัน) ----------------
  const runDraw = useCallback(
    (p) => {
      cancelRun();
      sampleRef.current = p.sample?.length ? p.sample : p.winners.map((w) => w.name);
      setStagePrize({ id: p.prizeId, title: p.prizeTitle, description: p.prizeDescription });
      setConfirmSlot(null);
      setSlots(p.winners.map((w) => ({ ...w, state: "rolling" })));
      setSpinSound(true);

      later(() => {
        setSpinSound(false);
        playWinSound(eventRef.current?.win_sound_url);
        const n = p.winners.length;
        const gap = n > 1 ? 220 : 0; // เปิดผลทีละใบ
        p.winners.forEach((w, i) =>
          later(() => setSlots((s) => s.map((x) => (x.logId === w.logId ? { ...x, state: "won" } : x))), i * gap)
        );
        later(() => {
          fireConfetti();
          refreshRef.current();
        }, (n - 1) * gap + 300);
      }, p.spinMs ?? SPIN_MS);
    },
    [cancelRun, later]
  );

  const runRedraw = useCallback(
    (p) => {
      if (!slotsRef.current.some((s) => s.logId === p.oldLogId)) {
        // เครื่องนี้ไม่เคยเห็นรอบก่อนหน้า (เพิ่งเปิดหน้า) แสดงเป็นการสุ่มใหม่ 1 คนแทน
        return runDraw({ prizeId: p.prizeId, prizeTitle: p.prizeTitle, prizeDescription: p.prizeDescription, winners: [p.winner], sample: p.sample, spinMs: p.spinMs });
      }
      sampleRef.current = p.sample?.length ? p.sample : [p.winner.name];
      setConfirmSlot(null);
      setSlots((s) => s.map((x) => (x.logId === p.oldLogId ? { ...x, state: "forfeited" } : x)));
      later(() => {
        setSlots((s) => s.map((x) => (x.logId === p.oldLogId ? { ...p.winner, state: "rolling" } : x)));
        setSpinSound(true);
        later(() => {
          setSpinSound(false);
          playWinSound(eventRef.current?.win_sound_url);
          setSlots((s) => s.map((x) => (x.logId === p.winner.logId ? { ...x, state: "won" } : x)));
          later(() => {
            fireConfetti();
            refreshRef.current();
          }, 250);
        }, p.spinMs ?? REDRAW_MS);
      }, 900);
    },
    [later, runDraw]
  );

  const markForfeit = useCallback((p) => {
    setSlots((s) => s.map((x) => (x.logId === p.logId ? { ...x, state: "forfeited" } : x)));
    refreshRef.current();
  }, []);

  // ---------------- รับสัญญาณจากเครื่องอื่น ----------------
  useEffect(() => {
    const ch = supabase
      .channel(CHANNEL)
      .on("broadcast", { event: "draw" }, ({ payload }) => runDraw(payload))
      .on("broadcast", { event: "redraw" }, ({ payload }) => runRedraw(payload))
      .on("broadcast", { event: "forfeit" }, ({ payload }) => markForfeit(payload))
      .on("broadcast", { event: "reset" }, () => {
        cancelRun();
        setSlots([]);
        refreshRef.current();
      })
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    channelRef.current = ch;
    return () => {
      cancelRun();
      supabase.removeChannel(ch);
    };
  }, [runDraw, runRedraw, markForfeit, cancelRun]);

  const send = (evt, payload) => channelRef.current?.send({ type: "broadcast", event: evt, payload });

  // ---------------- ผู้จัดกดสุ่ม ----------------
  function humanError(e) {
    const m = String(e?.message || e);
    if (e?.code === "PGRST202") return t("err_run_sql");
    if (m.includes("NOT_ELIGIBLE")) return t("err_not_eligible");
    if (m.includes("PRIZE_NOT_ENOUGH")) return t("dr_prize_small", { n: prize?.remaining_quantity ?? 0 });
    if (m.includes("NO_PARTICIPANTS")) return t("dr_no_pool");
    return t("err_generic", { msg: m });
  }

  async function startDraw() {
    if (spinning) return;
    setMsg("");
    if (!prize) return setMsg(t("dr_no_prize"));
    const n = mode === "single" ? 1 : Math.max(1, Math.min(Number(count) || 1, MAX_BATCH));
    if (prize.remaining_quantity < n) return setMsg(t("dr_prize_small", { n: prize.remaining_quantity }));

    unlockAudio();
    setBusy(true);
    try {
      // 1) ดึงผู้มีสิทธิ์ทั้งหมด → 2) สุ่มด้วย Web Crypto + Fisher-Yates
      const pool = await fetchAll(() => supabase.rpc("eligible_participants", { p_prize_id: prize.id }));
      if (pool.length === 0) throw new Error("NO_PARTICIPANTS");
      if (pool.length < n) return setMsg(t("dr_pool_small", { n: pool.length }));
      const picked = pickWinners(pool, n);

      // 3) บันทึกผลลงฐานข้อมูลก่อนเล่นแอนิเมชัน (เน็ตหลุดหรือกด F5 ผลก็ไม่หาย)
      const { data, error } = await supabase.rpc("record_winners", {
        p_prize_id: prize.id,
        p_participant_ids: picked.map((p) => p.id),
      });
      if (error) throw error;

      const winners = data.map((r) => ({ logId: r.log_id, name: r.out_full_name, ticket: r.out_ticket_code }));
      const sample = shuffle(pool).slice(0, 80).map((p) => p.full_name);
      const payload = { prizeId: prize.id, prizeTitle: prize.title, prizeDescription: prize.description, winners, sample, spinMs: SPIN_MS };
      send("draw", payload); // ส่งให้เครื่องอื่นแสดงผลพร้อมกัน
      runDraw(payload);
    } catch (e) {
      setMsg(humanError(e));
    } finally {
      setBusy(false);
    }
  }
  startRef.current = startDraw;

  // สละสิทธิ์: คืนรางวัล แล้วสุ่มคนใหม่แทนในช่องเดิม
  async function forfeitAndRedraw(slot) {
    if (spinning || !stagePrize) return;
    setMsg("");
    setBusy(true);
    try {
      const { error } = await supabase.rpc("forfeit_winner", { p_log_id: slot.logId });
      if (error) throw error;

      const pool = await fetchAll(() => supabase.rpc("eligible_participants", { p_prize_id: stagePrize.id }));
      if (pool.length === 0) {
        send("forfeit", { logId: slot.logId });
        markForfeit({ logId: slot.logId });
        return setMsg(t("dr_no_pool"));
      }
      const [pick] = pickWinners(pool, 1);
      const { data, error: e2 } = await supabase.rpc("record_winners", {
        p_prize_id: stagePrize.id,
        p_participant_ids: [pick.id],
      });
      if (e2) throw e2;

      const r = data[0];
      const payload = {
        oldLogId: slot.logId,
        prizeId: stagePrize.id,
        prizeTitle: stagePrize.title,
        prizeDescription: stagePrize.description,
        winner: { logId: r.log_id, name: r.out_full_name, ticket: r.out_ticket_code },
        sample: shuffle(pool).slice(0, 80).map((p) => p.full_name),
        spinMs: REDRAW_MS,
      };
      send("redraw", payload);
      runRedraw(payload);
    } catch (e) {
      setMsg(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  // ---------------- ปุ่มและคีย์ลัด ----------------
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.()?.catch(() => {});
  }

  function toggleMute() {
    const next = !muted;
    setMutedState(next);
    setMuted(next);
    try {
      localStorage.setItem("ld_muted", next ? "1" : "0");
    } catch {}
  }

  function begin() {
    unlockAudio();
    toggleFullscreen();
    setNeedTap(false);
  }

  useEffect(() => {
    try {
      const m = localStorage.getItem("ld_muted") === "1";
      setMutedState(m);
      setMuted(m);
    } catch {}
    // ?view=1 = โหมดดูอย่างเดียวสำหรับจอโปรเจกเตอร์ (ซ่อนแผงควบคุม ต้องแตะหนึ่งครั้งเพื่อเปิดเสียง)
    if (new URLSearchParams(window.location.search).get("view") === "1") {
      setViewOnly(true);
      setNeedTap(true);
    }
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(e.target?.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!viewOnlyRef.current) startRef.current();
      } else if (e.key === "h" || e.key === "H") setViewOnly((v) => !v);
      else if (e.key === "f" || e.key === "F") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---------------- ส่วนแสดงผล ----------------
  const maxCount = Math.max(1, Math.min(MAX_BATCH, prize?.remaining_quantity ?? MAX_BATCH, poolCount ?? MAX_BATCH));
  const shownPrize = stagePrize ?? (prize ? { title: prize.title, description: prize.description } : null);
  const idle = slots.length === 0;
  const display = idle ? [{ logId: "idle", name: t("dr_ready"), ticket: "···", state: "idle" }] : slots;
  const big = display.length === 1;
  const canForfeit = !viewOnly && !spinning;

  return (
    <main className="dr" style={{ backgroundImage: event.bg_image_url ? `url("${event.bg_image_url}")` : undefined }}>
      <div className="dr-shade" style={{ background: `rgba(8,10,28,${event.bg_overlay_opacity})` }} />

      {needTap && (
        <button className="dr-tap" onClick={begin}>
          <span className="dr-tap-title">{t("dr_tap")}</span>
          <span className="dr-tap-sub">{t("dr_tap_sub")}</span>
          <span className="dr-tap-status">{connected ? t("dr_connected") : t("dr_connecting")}</span>
        </button>
      )}

      {/* เครื่องมือมุมขวาบน (โหมดดูอย่างเดียวจะจางหาย เอาเมาส์ไปชี้จึงเห็น) */}
      <div className={`dr-tools ${viewOnly ? "faded" : ""}`}>
        <LangSwitch />
        <button className="dr-icon" onClick={toggleMute} title={muted ? t("dr_unmute") : t("dr_mute")} aria-label={muted ? t("dr_unmute") : t("dr_mute")}>
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <button className="dr-icon" onClick={toggleFullscreen} title={t("dr_fullscreen")} aria-label={t("dr_fullscreen")}>
          <Maximize size={20} />
        </button>
        <button className="dr-icon" onClick={() => setViewOnly((v) => !v)} title={viewOnly ? t("dr_show") : t("dr_hide")} aria-label={viewOnly ? t("dr_show") : t("dr_hide")}>
          {viewOnly ? <Eye size={20} /> : <EyeOff size={20} />}
        </button>
        <a className="dr-icon" href="/admin" title={t("dr_admin")} aria-label={t("dr_admin")}>
          <LayoutDashboard size={20} />
        </a>
      </div>

      <div className="dr-content">
        <header className="dr-head">
          <h1 className="dr-title">{event.title}</h1>
          {event.subtitle && <p className="dr-subtitle">{event.subtitle}</p>}
        </header>

        <section className="dr-stage">
          <div className="dr-stage-inner">
            {shownPrize && (
              <div className="dr-prize">
                <span>{shownPrize.title}</span>
                {shownPrize.description && <small>{shownPrize.description}</small>}
              </div>
            )}

            <div className={big ? "dr-single" : "dr-grid"}>
              {display.map((slot, i) => {
                const isRolling = slot.state === "rolling";
                const name = isRolling ? rollNames[i] || "…" : slot.name;
                const code = isRolling || slot.state === "idle" ? "···" : slot.ticket;
                return (
                  <div className="dr-slot" key={slot.logId}>
                    {big ? (
                      <div className={`dr-ticket ${slot.state}`}>
                        <div className="dr-ticket-main"><div className="dr-name">{name}</div></div>
                        <div className="dr-ticket-stub">
                          <span>{t("dr_ticket")}</span>
                          <strong>{code}</strong>
                        </div>
                      </div>
                    ) : (
                      <div className={`dr-chip ${slot.state}`}>
                        <div className="dr-chip-name">{name}</div>
                        <div className="dr-chip-code">{code}</div>
                      </div>
                    )}

                    {slot.state === "forfeited" && <span className="dr-tag">{t("dr_forfeited")}</span>}
                    {slot.state === "won" && canForfeit && (
                      confirmSlot === slot.logId ? (
                        <button className="dr-forfeit sure" onClick={() => forfeitAndRedraw(slot)}>{t("dr_forfeit_confirm")}</button>
                      ) : (
                        <button className="dr-forfeit" onClick={() => setConfirmSlot(slot.logId)}>{t("dr_forfeit")}</button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {recent.length > 0 && (
          <footer className="dr-recent">
            <span>{t("dr_recent")}</span>
            <ul>
              {recent.map((r) => (
                <li key={r.id}>{r.participants?.full_name} · {r.prizes?.title}</li>
              ))}
            </ul>
          </footer>
        )}
      </div>

      {/* แผงควบคุมของผู้จัด */}
      {!viewOnly && (
        <div className="dr-dock">
          {msg && <p className="dr-msg" role="alert">{msg}</p>}
          <div className="dr-dock-row">
            <label className="dr-dock-field">
              <span>{t("dr_prize")}</span>
              <select value={prizeId} disabled={spinning}
                onChange={(e) => { setPrizeId(e.target.value); e.target.blur(); }}>
                {prizes.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.remaining_quantity <= 0}>
                    {p.title} ({p.remaining_quantity}/{p.total_quantity})
                  </option>
                ))}
              </select>
            </label>

            <div className="dr-dock-field">
              <span>{t("dr_mode")}</span>
              <div className="dr-seg">
                <button className={mode === "single" ? "on" : ""} disabled={spinning} onClick={() => setMode("single")}>{t("dr_single")}</button>
                <button className={mode === "batch" ? "on" : ""} disabled={spinning} onClick={() => setMode("batch")}>{t("dr_batch")}</button>
              </div>
            </div>

            {mode === "batch" && (
              <div className="dr-dock-field">
                <span>{t("dr_count")}</span>
                <div className="dr-step">
                  <button disabled={spinning || count <= 1} onClick={() => setCount((c) => Math.max(1, Math.min(c, maxCount) - 1))} aria-label="-"><Minus size={16} /></button>
                  <input type="number" min="1" max={maxCount} value={Math.min(count, maxCount)}
                    onChange={(e) => setCount(Math.max(1, Math.min(maxCount, Number(e.target.value) || 1)))} />
                  <button disabled={spinning || count >= maxCount} onClick={() => setCount((c) => Math.min(maxCount, Math.min(c, maxCount) + 1))} aria-label="+"><Plus size={16} /></button>
                </div>
              </div>
            )}

            <div className="dr-go-wrap">
              <button className="dr-go" onClick={startDraw} disabled={spinning || !prize}>
                <Dices size={26} />
                {spinning ? t("dr_drawing") : t("dr_start")}
              </button>
              <small>
                {poolCount !== null && <>{t("dr_pool", { n: poolCount })} · </>}
                {t("dr_hint")}
              </small>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
