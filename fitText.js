// คำนวณให้ชื่อทุกคนพอดีกรอบเสมอ: เลือกจำนวนคอลัมน์ + ขนาดตัวอักษรที่ "ใหญ่ที่สุด" ที่ยังใส่การ์ดได้ครบ
// ประมาณความกว้างตัวอักษรเพราะไม่รู้ฟอนต์ที่แน่นอน จึงเผื่อไว้เล็กน้อย (ปรับ EM ถ้าอยากให้เผื่อมากขึ้น)

const EM = 0.62; // ความกว้างเฉลี่ยของตัวอักษรตัวหนา (หน่วย em)
const SPACE = 0.3; // ความกว้างช่องว่าง (em)
const SAFETY = 0.92; // เผื่อความกว้างไว้ 8%
const MARK = /\p{Mn}/gu; // สระบน/ล่างและวรรณยุกต์ (ไทย/ลาว) ไม่กินความกว้าง

const units = (s) => s.replace(MARK, "").length * EM;

// แยกชื่อเป็นคำตามช่องว่าง (ชื่อ / นามสกุล) เพื่อตัดบรรทัดเฉพาะตรงช่องว่าง ไม่ตัดกลางคำ
export function splitWords(name) {
  return String(name ?? "").trim().split(/\s+/).filter(Boolean);
}

// จำนวนบรรทัดที่ต้องใช้ เมื่อกว้างได้ capacity em ต่อบรรทัด
function linesFor(words, capacity) {
  let lines = 1;
  let used = 0;
  for (const w of words) {
    const wu = units(w);
    if (used === 0) used = wu;
    else if (used + SPACE + wu <= capacity) used += SPACE + wu;
    else {
      lines++;
      used = wu;
    }
  }
  return lines;
}

/**
 * names   รายชื่อที่จะแสดง
 * width/height  พื้นที่ว่าง (px)
 * extra   ความสูงเพิ่มต่อการ์ด หน่วย em (เช่น บรรทัดรหัสบัตร, ปุ่มสละสิทธิ์)
 * คืน { cols, rows, fs, lines, overflow } ; overflow = true แปลว่าเล็กสุดแล้วก็ยังไม่พอ ให้เลื่อนดูได้
 */
export function fitLayout({
  names, width, height, gap = 14, padX = 0.8, padY = 0.9, extra = 0,
  maxFs = 72, minFs = 14, maxCols,
}) {
  const n = names.length;
  const lists = names.map(splitWords);
  const longest = Math.max(0, ...lists.map((ws) => Math.max(0, ...ws.map(units))));
  let best = null;

  for (let cols = 1; cols <= Math.min(n, maxCols ?? n); cols++) {
    const rows = Math.ceil(n / cols);
    const cellW = (width - gap * (cols - 1)) / cols;
    const cellH = (height - gap * (rows - 1)) / rows;
    if (cellW <= 0 || cellH <= 0) continue;

    for (let fs = maxFs; fs >= minFs; fs--) {
      const capacity = ((cellW - 2 * padX * fs) / fs) * SAFETY;
      if (capacity < longest) continue; // คำเดียวยาวเกินความกว้างการ์ด
      const lines = Math.max(...lists.map((ws) => linesFor(ws, capacity)));
      if ((lines * 1.25 + 2 * padY + extra) * fs <= cellH) {
        const empty = rows * cols - n; // ช่องว่างที่เหลือ ยิ่งน้อยยิ่งสมดุล
        if (!best || fs > best.fs || (fs === best.fs && empty < best.empty)) {
          best = { cols, rows, fs, lines, empty, overflow: false };
        }
        break; // fs ลดลงเรื่อยๆ ตัวแรกที่พอดีคือใหญ่สุดของจำนวนคอลัมน์นี้
      }
    }
  }

  if (best) return best;
  // ไม่มีแบบไหนพอดี: ใช้ตัวเล็กสุด แล้วให้เลื่อนดูในกรอบ
  const cols = Math.max(1, Math.min(n, Math.floor((width + gap) / (minFs * 9 + gap))));
  return { cols, rows: Math.ceil(n / cols), fs: minFs, lines: 3, empty: 0, overflow: true };
}
