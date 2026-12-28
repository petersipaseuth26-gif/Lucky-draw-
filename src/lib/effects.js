// เสียงและพลุกระดาษสำหรับหน้า /display (ไม่ต้องใช้ไฟล์เสียงหรือไลบรารีเพิ่ม)

let ctx = null;

// เบราว์เซอร์ไม่ยอมเล่นเสียงจนกว่าผู้ใช้จะกดอะไรสักอย่าง จึงต้องเรียกตอนกดปุ่มเริ่ม
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
}

function beep(freq, start, dur, type = "sine", vol = 0.15) {
  if (!ctx) return;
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

// เสียงติ๊กระหว่างชื่อวิ่ง
export function playTick() {
  beep(880, 0, 0.05, "square", 0.04);
}

// เสียงประกาศผู้ชนะ: ไล่โน้ตขึ้นแล้วค้างโน้ตสูง
export function playWin() {
  [523, 659, 784].forEach((f, i) => beep(f, i * 0.12, 0.3, "triangle", 0.2));
  beep(1047, 0.36, 1.0, "triangle", 0.22);
}

// พลุกระดาษวาดบน canvas เต็มจอ คืนฟังก์ชันสำหรับหยุดก่อนเวลา
export function launchConfetti(canvas, duration = 4500) {
  const g = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#ffd54a", "#e4405f", "#4fd1c5", "#fff6dd", "#8b7cf6"];
  const pieces = Array.from({ length: 180 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.6,
    w: 8 + Math.random() * 8,
    h: 12 + Math.random() * 10,
    vx: -2 + Math.random() * 4,
    vy: 3 + Math.random() * 4,
    rot: Math.random() * Math.PI,
    vr: -0.2 + Math.random() * 0.4,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const end = performance.now() + duration;
  let raf;

  function frame(now) {
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = p.color;
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
    if (now < end) raf = requestAnimationFrame(frame);
    else g.clearRect(0, 0, canvas.width, canvas.height);
  }
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    g.clearRect(0, 0, canvas.width, canvas.height);
  };
}
