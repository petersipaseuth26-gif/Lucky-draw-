// ===== PATH: src/lib/importer.js  [สร้างใหม่] =====
// ตัวช่วยนำเข้ารายชื่อ: ใช้ร่วมกันทั้งแบบวางข้อความและ Google Sheets

export function normalizeName(s) {
  return String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
}

// 1 บรรทัด = 1 คน (ถ้าคัดลอกจาก Excel/Sheets หลายคอลัมน์ จะแยกด้วยแท็บ: ชื่อ / รหัสบัตร / ข้อมูลเพิ่มเติม)
export function parsePasted(text) {
  const rows = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const cells = line.split("\t").map(normalizeName);
    if (!cells[0]) continue; // ตัดบรรทัดว่าง
    rows.push({ full_name: cells[0], ticket_code: cells[1] || "", contact_info: cells[2] || "" });
  }
  return rows;
}

// แปลงตารางจาก Google Sheets (อาเรย์ของแถว) ตามคอลัมน์ที่เลือก (-1 = ไม่ใช้)
export function rowsFromGrid(grid, { hasHeader, name, ticket, contact }) {
  const body = hasHeader ? grid.slice(1) : grid;
  const cell = (r, i) => (i >= 0 ? normalizeName(r[i]) : "");
  const rows = [];
  for (const r of body) {
    const full_name = cell(r, name);
    if (!full_name) continue;
    rows.push({ full_name, ticket_code: cell(r, ticket), contact_info: cell(r, contact) });
  }
  return rows;
}

// เดาคอลัมน์จากหัวตาราง (รองรับไทย/ลาว/อังกฤษ)
export function guessColumns(header) {
  const find = (re) => header.findIndex((h) => re.test(String(h ?? "")));
  const name = find(/name|ชื่อ|ຊື່/i);
  return {
    name: name >= 0 ? name : 0,
    ticket: find(/ticket|code|รหัส|บัตร|ລະຫັດ|ບັດ/i),
    contact: find(/contact|phone|tel|info|เบอร์|โทร|ติดต่อ|ເບີ|ໂທ|ຕິດຕໍ່/i),
  };
}

// ตัดรายชื่อซ้ำ: ซ้ำกันเองในชุดที่นำเข้า หรือซ้ำกับที่มีอยู่ (เทียบชื่อ และรหัสบัตรถ้าระบุมา)
export function dedupe(rows, existing = []) {
  const names = new Set(existing.map((e) => normalizeName(e.full_name).toLowerCase()));
  const codes = new Set(existing.map((e) => String(e.ticket_code ?? "").trim().toLowerCase()).filter(Boolean));
  const unique = [];
  let duplicates = 0;
  for (const r of rows) {
    const nameKey = r.full_name.toLowerCase();
    const codeKey = r.ticket_code ? r.ticket_code.toLowerCase() : "";
    if (names.has(nameKey) || (codeKey && codes.has(codeKey))) {
      duplicates++;
      continue;
    }
    names.add(nameKey);
    if (codeKey) codes.add(codeKey);
    unique.push(r);
  }
  return { unique, duplicates };
}

// สร้างรหัสบัตรให้แถวที่ไม่มี: T001, T002, … ต่อจากเลขสูงสุดที่มีอยู่ โดยไม่ชนกับรหัสที่ใช้แล้ว
export function assignTicketCodes(rows, existingCodes = []) {
  const used = new Set(existingCodes.map((c) => String(c ?? "").toLowerCase()).filter(Boolean));
  rows.forEach((r) => r.ticket_code && used.add(r.ticket_code.toLowerCase()));
  let max = 0;
  for (const c of used) {
    const m = /^t(\d+)$/.exec(c);
    if (m) max = Math.max(max, Number(m[1]));
  }
  const width = Math.max(3, String(max + rows.length).length);
  let n = max;
  return rows.map((r) => {
    if (r.ticket_code) return r;
    let code;
    do {
      code = "T" + String(++n).padStart(width, "0");
    } while (used.has(code.toLowerCase()));
    used.add(code.toLowerCase());
    return { ...r, ticket_code: code };
  });
}

// เพิ่มลงฐานข้อมูลทีละ 500 แถว
export async function insertParticipants(supabase, rows) {
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK).map((r) => ({
      full_name: r.full_name,
      ticket_code: r.ticket_code,
      contact_info: r.contact_info || "",
    }));
    const { error } = await supabase.from("participants").insert(chunk);
    if (error) throw error;
  }
}
