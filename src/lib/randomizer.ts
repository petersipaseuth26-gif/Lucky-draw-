// ===== PATH: src/lib/randomizer.ts  [สร้างใหม่] =====
// การสุ่มที่ยุติธรรม: Web Crypto API + Fisher-Yates Shuffle (ไม่ใช้ Math.random)

/** สุ่มจำนวนเต็ม 0..max-1 ด้วย crypto.getRandomValues โดยตัดค่าที่ทำให้เกิด modulo bias ทิ้ง */
export function secureInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) {
    throw new RangeError("max ต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 2^32");
  }
  const range = 2 ** 32;
  const limit = range - (range % max); // ค่าที่ >= limit จะทิ้ง เพื่อให้ทุกผลลัพธ์มีโอกาสเท่ากันพอดี
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
}

/** Fisher-Yates Shuffle: คืนอาเรย์ใหม่ ไม่แก้อาเรย์เดิม */
export function shuffle<T>(items: readonly T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** เลือกผู้ชนะ count คนจากรายชื่อ (ไม่ซ้ำกัน) */
export function pickWinners<T>(pool: readonly T[], count: number): T[] {
  const n = Math.max(0, Math.min(Math.floor(count), pool.length));
  return shuffle(pool).slice(0, n);
}
