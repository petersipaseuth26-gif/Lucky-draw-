// ===== PATH: src/lib/sound.js  [สร้างใหม่] =====
"use client";

// เสียงสำหรับหน้าสุ่ม: เสียง Preset สังเคราะห์ด้วย Web Audio (ไม่ต้องใช้ไฟล์) หรือไฟล์ .mp3 ที่อัปโหลดเอง
// source รูปแบบ "preset:ชื่อ" หรือ URL ของไฟล์

export const SPIN_PRESETS = ["tick", "roll", "none"];
export const WIN_PRESETS = ["fanfare", "chime", "none"];

let ctx = null;
let muted = false;
const activeAudio = new Set();

export function setMuted(value) {
  muted = !!value;
  activeAudio.forEach((a) => (a.muted = muted));
}

// เบราว์เซอร์ไม่เล่นเสียงจนกว่าผู้ใช้จะกด/แตะ จึงต้องเรียกตอนมี interaction
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
}

function tone(freq, start, dur, type = "sine", vol = 0.15) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

const isNone = (s) => !s || s === "preset:none";

// เริ่มเสียงตอนหมุน คืนฟังก์ชันสำหรับหยุด
export function startSpinSound(source) {
  if (isNone(source)) return () => {};
  if (source.startsWith("preset:")) {
    const name = source.slice(7);
    let n = 0;
    const iv = setInterval(
      () => {
        if (name === "roll") tone(170 + (n++ % 4) * 35, 0, 0.07, "triangle", 0.12);
        else tone(880, 0, 0.04, "square", 0.04);
      },
      name === "roll" ? 55 : 120
    );
    return () => clearInterval(iv);
  }
  const a = new Audio(source);
  a.loop = true;
  a.muted = muted;
  activeAudio.add(a);
  a.play().catch(() => {});
  return () => {
    a.pause();
    a.currentTime = 0;
    activeAudio.delete(a);
  };
}

// เสียงตอนประกาศผู้ชนะ
export function playWinSound(source) {
  if (isNone(source)) return;
  if (source.startsWith("preset:")) {
    const name = source.slice(7);
    if (name === "chime") {
      [1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.16, 0.9, "sine", 0.14));
    } else {
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.12, 0.3, "triangle", 0.2));
      tone(1047, 0.36, 1.0, "triangle", 0.22);
    }
    return;
  }
  const a = new Audio(source);
  a.muted = muted;
  a.play().catch(() => {});
}

// ใช้ในหน้าตั้งค่าเพื่อลองฟัง
export function previewSpin(source) {
  unlockAudio();
  const stop = startSpinSound(source);
  setTimeout(stop, 2000);
}

export function previewWin(source) {
  unlockAudio();
  playWinSound(source);
}
