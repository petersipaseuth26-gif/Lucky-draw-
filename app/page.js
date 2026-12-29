"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient"; // ถ้า export แบบ default ให้ใช้ import supabase from ...

const EMPTY_PRIZE = { title: "", description: "", total_quantity: 1 };
const EMPTY_PART = { full_name: "", ticket_code: "", contact_info: "" };
const RESET_WORD = "RESET"; // ต้องพิมพ์คำนี้เพื่อยืนยันการรีเซ็ต

export default function Home() {
  // ---------- state ----------
  const [tab, setTab] = useState("prizes"); // prizes | participants | history
  const [prizes, setPrizes] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null); // { type: "success" | "error", text }

  const [newPrize, setNewPrize] = useState(EMPTY_PRIZE);
  const [newPart, setNewPart] = useState(EMPTY_PART);
  const [editPrize, setEditPrize] = useState(null); // แถวที่กำลังแก้ไข (inline)
  const [editPart, setEditPart] = useState(null);
  const [search, setSearch] = useState("");

  const [confirmDel, setConfirmDel] = useState(null); // { kind, id, name }
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState("");
  const [busy, setBusy] = useState(false);

  const notify = (type, text) => setToast({ type, text });

  // แจ้งเตือนหายเองใน 4 วินาที
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // กด Esc เพื่อปิดหน้าต่างยืนยัน
  useEffect(() => {
    if (!resetOpen && !confirmDel) return;
    const onKey = (e) => {
      if (e.key === "Escape") closeModals();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resetOpen, confirmDel]);

  function closeModals() {
    setResetOpen(false);
    setResetText("");
    setConfirmDel(null);
  }

  // ---------- โหลดข้อมูลทั้ง 3 ตาราง ----------
  async function loadAll() {
    const [p, a, l] = await Promise.all([
      supabase.from("prizes").select("*").order("created_at"),
      supabase.from("participants").select("*").order("created_at"),
      supabase
        .from("draw_logs")
        .select("id, drawn_at, participants(full_name, ticket_code), prizes(title)")
        .order("drawn_at", { ascending: false }),
    ]);
    setLoading(false);
    const err = p.error || a.error || l.error;
    if (err) return notify("error", err.message);
    setPrizes(p.data);
    setParticipants(a.data);
    setLogs(l.data);
  }

  useEffect(() => {
    loadAll();
  }, []);

  // ---------- รางวัล: เพิ่ม / แก้ไข ----------
  async function addPrize(e) {
    e.preventDefault();
    const qty = Number(newPrize.total_quantity);
    if (!(qty >= 1)) return notify("error", "จำนวนรางวัลต้องมากกว่า 0");
    const { error } = await supabase.from("prizes").insert({
      title: newPrize.title,
      description: newPrize.description,
      total_quantity: qty,
      remaining_quantity: qty,
    });
    if (error) return notify("error", error.message);
    setNewPrize(EMPTY_PRIZE);
    notify("success", "เพิ่มรางวัลแล้ว");
    loadAll();
  }

  async function savePrize() {
    const { error } = await supabase
      .from("prizes")
      .update({
        title: editPrize.title,
        description: editPrize.description,
        total_quantity: Number(editPrize.total_quantity),
        remaining_quantity: Number(editPrize.remaining_quantity),
      })
      .eq("id", editPrize.id);
    if (error) return notify("error", error.message);
    setEditPrize(null);
    notify("success", "บันทึกแล้ว");
    loadAll();
  }

  // ---------- ผู้เข้าร่วม: เพิ่ม / แก้ไข ----------
  async function addParticipant(e) {
    e.preventDefault();
    const { error } = await supabase.from("participants").insert(newPart);
    if (error) return notify("error", error.message);
    setNewPart(EMPTY_PART);
    notify("success", "เพิ่มผู้เข้าร่วมแล้ว");
    loadAll();
  }

  async function savePart() {
    const { error } = await supabase
      .from("participants")
      .update({
        full_name: editPart.full_name,
        ticket_code: editPart.ticket_code,
        contact_info: editPart.contact_info,
      })
      .eq("id", editPart.id);
    if (error) return notify("error", error.message);
    setEditPart(null);
    notify("success", "บันทึกแล้ว");
    loadAll();
  }

  // ---------- ลบ (ผ่านหน้าต่างยืนยัน) ----------
  async function doDelete() {
    const { kind, id } = confirmDel;
    setBusy(true);
    const table = kind === "prize" ? "prizes" : "participants";
    const { error } = await supabase.from(table).delete().eq("id", id);
    setBusy(false);
    setConfirmDel(null);
    if (error) {
      // 23503 = ถูกอ้างอิงจากตารางอื่น (มีประวัติการจับรางวัลของรายการนี้)
      return notify(
        "error",
        error.code === "23503"
          ? "ลบไม่ได้ เพราะมีประวัติการจับรางวัลอ้างอิงอยู่ ลองรีเซ็ตผลรางวัลก่อน"
          : "ลบไม่ได้: " + error.message
      );
    }
    notify("success", "ลบเรียบร้อย");
    loadAll();
  }

  // ---------- รีเซ็ตผลรางวัล (เรียกฟังก์ชัน reset_draw ใน Postgres ให้ทำพร้อมกันทั้งหมด) ----------
  async function doReset() {
    setBusy(true);
    const { error } = await supabase.rpc("reset_draw");
    setBusy(false);
    if (error) {
      // PGRST202 = ยังไม่ได้สร้างฟังก์ชันนี้ใน Supabase
      return notify(
        "error",
        error.code === "PGRST202"
          ? "ยังไม่ได้สร้างฟังก์ชัน reset_draw ใน Supabase ให้รันไฟล์ 002_reset_draw.sql ก่อน"
          : error.message
      );
    }
    closeModals();
    notify("success", "รีเซ็ตผลรางวัลเรียบร้อย ทุกคนกลับมามีสิทธิ์สุ่มอีกครั้ง");
    loadAll();
  }

  // ---------- ค่าสรุปสำหรับการ์ดด้านบน ----------
  const total = participants.length;
  const won = participants.filter((p) => p.is_won).length;
  const prizeLeft = prizes.reduce((n, p) => n + p.remaining_quantity, 0);
  const prizeAll = prizes.reduce((n, p) => n + p.total_quantity, 0);

  const keyword = search.trim().toLowerCase();
  const shownParts = participants.filter(
    (p) =>
      !keyword ||
      p.full_name?.toLowerCase().includes(keyword) ||
      p.ticket_code?.toLowerCase().includes(keyword)
  );

  // ---------- ส่วนแสดงผล ----------
  return (
    <main className="ld">
      <style>{css}</style>

      <header className="ld-head">
        <div>
          <h1>Lucky Draw</h1>
          <p className="ld-sub">จัดการรางวัลและผู้เข้าร่วม</p>
        </div>
        <div className="ld-actions">
          <a className="ld-btn ld-btn-primary" href="/control">ไปหน้าสุ่มรางวัล</a>
          <a className="ld-btn" href="/display" target="_blank" rel="noreferrer">เปิดจอแสดงผล</a>
          <button className="ld-btn ld-btn-ghost-danger" onClick={() => setResetOpen(true)}>
            รีเซ็ตผลรางวัล
          </button>
        </div>
      </header>

      {/* สรุปภาพรวม */}
      <section className="ld-stats" aria-label="สรุปภาพรวม">
        <Stat label="ผู้เข้าร่วมทั้งหมด" value={total} />
        <Stat label="รอสุ่ม" value={total - won} />
        <Stat label="ได้รางวัลแล้ว" value={won} />
        <Stat label="รางวัลคงเหลือ" value={`${prizeLeft}/${prizeAll}`} />
      </section>

      {/* แท็บ */}
      <div className="ld-tabs" role="tablist">
        {[
          ["prizes", `รางวัล (${prizes.length})`],
          ["participants", `ผู้เข้าร่วม (${total})`],
          ["history", `ประวัติ (${logs.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={`ld-tab ${tab === key ? "on" : ""}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="ld-muted">กำลังโหลด…</p>}

      {/* ===== แท็บรางวัล ===== */}
      {tab === "prizes" && (
        <section className="ld-card">
          <form className="ld-form" onSubmit={addPrize}>
            <label className="ld-field ld-grow2">
              <span>ชื่อรางวัล</span>
              <input
                className="ld-input"
                required
                placeholder="เช่น iPad Air"
                value={newPrize.title}
                onChange={(e) => setNewPrize({ ...newPrize, title: e.target.value })}
              />
            </label>
            <label className="ld-field ld-grow2">
              <span>รายละเอียด</span>
              <input
                className="ld-input"
                placeholder="เช่น รางวัลที่ 1"
                value={newPrize.description}
                onChange={(e) => setNewPrize({ ...newPrize, description: e.target.value })}
              />
            </label>
            <label className="ld-field ld-narrow">
              <span>จำนวน</span>
              <input
                className="ld-input"
                type="number"
                min="1"
                required
                value={newPrize.total_quantity}
                onChange={(e) => setNewPrize({ ...newPrize, total_quantity: e.target.value })}
              />
            </label>
            <button className="ld-btn ld-btn-primary">เพิ่มรางวัล</button>
          </form>

          <div className="ld-scroll">
            <table className="ld-table">
              <thead>
                <tr>
                  <th>ชื่อรางวัล</th>
                  <th>รายละเอียด</th>
                  <th>ทั้งหมด</th>
                  <th>คงเหลือ</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {prizes.map((p) =>
                  editPrize?.id === p.id ? (
                    <tr key={p.id}>
                      <td>
                        <input className="ld-input" value={editPrize.title}
                          onChange={(e) => setEditPrize({ ...editPrize, title: e.target.value })} />
                      </td>
                      <td>
                        <input className="ld-input" value={editPrize.description ?? ""}
                          onChange={(e) => setEditPrize({ ...editPrize, description: e.target.value })} />
                      </td>
                      <td>
                        <input className="ld-input ld-num" type="number" value={editPrize.total_quantity}
                          onChange={(e) => setEditPrize({ ...editPrize, total_quantity: e.target.value })} />
                      </td>
                      <td>
                        <input className="ld-input ld-num" type="number" value={editPrize.remaining_quantity}
                          onChange={(e) => setEditPrize({ ...editPrize, remaining_quantity: e.target.value })} />
                      </td>
                      <td className="ld-row-actions">
                        <button className="ld-btn ld-btn-sm ld-btn-primary" onClick={savePrize}>บันทึก</button>
                        <button className="ld-btn ld-btn-sm" onClick={() => setEditPrize(null)}>ยกเลิก</button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={p.id}>
                      <td><strong>{p.title}</strong></td>
                      <td className="ld-muted">{p.description}</td>
                      <td>{p.total_quantity}</td>
                      <td>
                        {/* แถบแสดงจำนวนที่เหลือ */}
                        <div className="ld-bar" aria-hidden="true">
                          <div style={{ width: `${p.total_quantity ? (p.remaining_quantity / p.total_quantity) * 100 : 0}%` }} />
                        </div>
                        <span className={p.remaining_quantity === 0 ? "ld-muted" : ""}>
                          {p.remaining_quantity === 0 ? "หมดแล้ว" : `${p.remaining_quantity} ชิ้น`}
                        </span>
                      </td>
                      <td className="ld-row-actions">
                        <button className="ld-btn ld-btn-sm" onClick={() => setEditPrize(p)}>แก้ไข</button>
                        <button className="ld-btn ld-btn-sm ld-btn-text-danger"
                          onClick={() => setConfirmDel({ kind: "prize", id: p.id, name: p.title })}>ลบ</button>
                      </td>
                    </tr>
                  )
                )}
                {!loading && prizes.length === 0 && (
                  <tr><td colSpan={5} className="ld-empty">ยังไม่มีรางวัล เพิ่มรางวัลแรกได้ที่ฟอร์มด้านบน</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===== แท็บผู้เข้าร่วม ===== */}
      {tab === "participants" && (
        <section className="ld-card">
          <form className="ld-form" onSubmit={addParticipant}>
            <label className="ld-field ld-grow2">
              <span>ชื่อ-นามสกุล</span>
              <input className="ld-input" required value={newPart.full_name}
                onChange={(e) => setNewPart({ ...newPart, full_name: e.target.value })} />
            </label>
            <label className="ld-field">
              <span>รหัสบัตร</span>
              <input className="ld-input" required placeholder="เช่น T005" value={newPart.ticket_code}
                onChange={(e) => setNewPart({ ...newPart, ticket_code: e.target.value })} />
            </label>
            <label className="ld-field">
              <span>เบอร์ติดต่อ</span>
              <input className="ld-input" value={newPart.contact_info}
                onChange={(e) => setNewPart({ ...newPart, contact_info: e.target.value })} />
            </label>
            <button className="ld-btn ld-btn-primary">เพิ่มผู้เข้าร่วม</button>
          </form>

          <input
            className="ld-input ld-search"
            placeholder="ค้นหาชื่อหรือรหัสบัตร"
            aria-label="ค้นหาผู้เข้าร่วม"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="ld-scroll">
            <table className="ld-table">
              <thead>
                <tr>
                  <th>ชื่อ</th>
                  <th>รหัสบัตร</th>
                  <th>ติดต่อ</th>
                  <th>สถานะ</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shownParts.map((p) =>
                  editPart?.id === p.id ? (
                    <tr key={p.id}>
                      <td>
                        <input className="ld-input" value={editPart.full_name}
                          onChange={(e) => setEditPart({ ...editPart, full_name: e.target.value })} />
                      </td>
                      <td>
                        <input className="ld-input" value={editPart.ticket_code}
                          onChange={(e) => setEditPart({ ...editPart, ticket_code: e.target.value })} />
                      </td>
                      <td>
                        <input className="ld-input" value={editPart.contact_info ?? ""}
                          onChange={(e) => setEditPart({ ...editPart, contact_info: e.target.value })} />
                      </td>
                      <td></td>
                      <td className="ld-row-actions">
                        <button className="ld-btn ld-btn-sm ld-btn-primary" onClick={savePart}>บันทึก</button>
                        <button className="ld-btn ld-btn-sm" onClick={() => setEditPart(null)}>ยกเลิก</button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={p.id}>
                      <td><strong>{p.full_name}</strong></td>
                      <td>{p.ticket_code}</td>
                      <td className="ld-muted">{p.contact_info}</td>
                      <td>
                        <span className={`ld-badge ${p.is_won ? "won" : "wait"}`}>
                          {p.is_won ? "ได้รางวัลแล้ว" : "รอสุ่ม"}
                        </span>
                      </td>
                      <td className="ld-row-actions">
                        <button className="ld-btn ld-btn-sm" onClick={() => setEditPart(p)}>แก้ไข</button>
                        <button className="ld-btn ld-btn-sm ld-btn-text-danger"
                          onClick={() => setConfirmDel({ kind: "participant", id: p.id, name: p.full_name })}>ลบ</button>
                      </td>
                    </tr>
                  )
                )}
                {!loading && shownParts.length === 0 && (
                  <tr><td colSpan={5} className="ld-empty">
                    {participants.length === 0 ? "ยังไม่มีผู้เข้าร่วม" : "ไม่พบรายชื่อที่ตรงกับคำค้นหา"}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===== แท็บประวัติ ===== */}
      {tab === "history" && (
        <section className="ld-card">
          <div className="ld-scroll">
            <table className="ld-table">
              <thead>
                <tr><th>เวลา</th><th>ผู้โชคดี</th><th>รหัสบัตร</th><th>รางวัล</th></tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="ld-muted">{new Date(l.drawn_at).toLocaleString("th-TH")}</td>
                    <td><strong>{l.participants?.full_name}</strong></td>
                    <td>{l.participants?.ticket_code}</td>
                    <td>{l.prizes?.title}</td>
                  </tr>
                ))}
                {!loading && logs.length === 0 && (
                  <tr><td colSpan={4} className="ld-empty">ยังไม่มีการจับรางวัล</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===== หน้าต่างยืนยันการลบ ===== */}
      {confirmDel && (
        <Modal title="ยืนยันการลบ" onClose={closeModals}>
          <p>ต้องการลบ <strong>{confirmDel.name}</strong> ใช่ไหม การลบไม่สามารถย้อนกลับได้</p>
          <div className="ld-modal-actions">
            <button className="ld-btn" onClick={closeModals}>ยกเลิก</button>
            <button className="ld-btn ld-btn-danger" onClick={doDelete} disabled={busy}>
              {busy ? "กำลังลบ…" : "ลบ"}
            </button>
          </div>
        </Modal>
      )}

      {/* ===== หน้าต่างยืนยันการรีเซ็ตผลรางวัล ===== */}
      {resetOpen && (
        <Modal title="รีเซ็ตผลรางวัลทั้งหมด?" onClose={closeModals}>
          <p>การรีเซ็ตจะทำสิ่งต่อไปนี้พร้อมกัน และย้อนกลับไม่ได้</p>
          <ul className="ld-list">
            <li>ผู้เข้าร่วมทุกคนกลับมามีสิทธิ์สุ่มอีกครั้ง ({won} คนที่ได้รางวัลไปแล้ว)</li>
            <li>จำนวนรางวัลคงเหลือกลับไปเท่ากับจำนวนทั้งหมด</li>
            <li>ลบประวัติการจับรางวัลทั้งหมด ({logs.length} รายการ)</li>
          </ul>
          <label className="ld-field">
            <span>พิมพ์ <strong>{RESET_WORD}</strong> เพื่อยืนยัน</span>
            <input
              className="ld-input"
              autoFocus
              value={resetText}
              onChange={(e) => setResetText(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="ld-modal-actions">
            <button className="ld-btn" onClick={closeModals}>ยกเลิก</button>
            <button
              className="ld-btn ld-btn-danger"
              onClick={doReset}
              disabled={busy || resetText.trim().toUpperCase() !== RESET_WORD}
            >
              {busy ? "กำลังรีเซ็ต…" : "รีเซ็ตผลรางวัล"}
            </button>
          </div>
        </Modal>
      )}

      {/* แจ้งเตือน */}
      {toast && (
        <div className={`ld-toast ${toast.type}`} role="status">
          {toast.text}
        </div>
      )}
    </main>
  );
}

// ---------- ส่วนประกอบย่อย ----------
function Stat({ label, value }) {
  return (
    <div className="ld-stat">
      <span className="ld-stat-label">{label}</span>
      <strong className="ld-stat-value">{value}</strong>
    </div>
  );
}

function Modal({ title, children, onClose }) {
  return (
    <div
      className="ld-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="ld-modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

// ---------- style ----------
const css = `
  .ld {
    --bg: #f6f7f9; --surface: #fff; --border: #e6e8ec;
    --text: #1f2430; --muted: #6b7280;
    --primary: #5b4bc4; --primary-hover: #4a3cab; --primary-soft: #efedfb;
    --danger: #d92d20; --danger-soft: #fef3f2;
    --ok: #067647; --ok-soft: #ecfdf3;
    min-height: 100vh; box-sizing: border-box;
    max-width: 1040px; margin: 0 auto; padding: 32px 20px 80px;
    background: var(--bg); color: var(--text);
    font-family: var(--font-kanit), system-ui, sans-serif;
  }
  .ld *, .ld *::before, .ld *::after { box-sizing: border-box; }
  .ld h1 { margin: 0; font-size: 32px; }
  .ld h2 { margin: 0 0 12px; font-size: 20px; }
  .ld-sub, .ld-muted { color: var(--muted); }
  .ld-sub { margin: 2px 0 0; }

  .ld-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; }
  .ld-actions { display: flex; gap: 8px; flex-wrap: wrap; }

  .ld-btn {
    display: inline-flex; align-items: center; justify-content: center;
    padding: 9px 16px; font: inherit; font-size: 15px; line-height: 1.2;
    color: var(--text); background: var(--surface);
    border: 1px solid var(--border); border-radius: 10px;
    text-decoration: none; cursor: pointer; transition: background .15s, border-color .15s;
  }
  .ld-btn:hover { background: #f1f2f5; }
  .ld-btn:disabled { opacity: .5; cursor: not-allowed; }
  .ld-btn-primary { background: var(--primary); border-color: var(--primary); color: #fff; }
  .ld-btn-primary:hover { background: var(--primary-hover); }
  .ld-btn-danger { background: var(--danger); border-color: var(--danger); color: #fff; }
  .ld-btn-danger:hover:not(:disabled) { background: #b42318; }
  .ld-btn-ghost-danger { color: var(--danger); border-color: #f4c7c3; }
  .ld-btn-ghost-danger:hover { background: var(--danger-soft); }
  .ld-btn-text-danger { color: var(--danger); }
  .ld-btn-sm { padding: 6px 12px; font-size: 14px; }
  .ld a:focus-visible, .ld button:focus-visible, .ld input:focus-visible, .ld select:focus-visible {
    outline: 3px solid #b9b0f3; outline-offset: 1px;
  }

  .ld-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 24px; }
  .ld-stat { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 4px; }
  .ld-stat-label { color: var(--muted); font-size: 14px; }
  .ld-stat-value { font-size: 30px; line-height: 1.1; }

  .ld-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--border); margin-bottom: 16px; overflow-x: auto; }
  .ld-tab { padding: 10px 16px; font: inherit; font-size: 15px; color: var(--muted); background: none; border: none; border-bottom: 3px solid transparent; cursor: pointer; white-space: nowrap; }
  .ld-tab:hover { color: var(--text); }
  .ld-tab.on { color: var(--primary); border-bottom-color: var(--primary); font-weight: 600; }

  .ld-card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 20px; }

  .ld-form { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; margin-bottom: 20px; }
  .ld-field { display: flex; flex-direction: column; gap: 6px; flex: 1 1 150px; min-width: 0; }
  .ld-field > span { font-size: 14px; color: var(--muted); }
  .ld-grow2 { flex: 2 1 220px; }
  .ld-narrow { flex: 0 1 100px; }
  .ld-input { width: 100%; padding: 9px 12px; font: inherit; font-size: 15px; color: var(--text); background: #fff; border: 1px solid #d0d5dd; border-radius: 10px; min-width: 0; }
  .ld-input:focus { border-color: var(--primary); }
  .ld-num { max-width: 100px; }
  .ld-search { max-width: 340px; margin-bottom: 12px; }

  .ld-scroll { overflow-x: auto; }
  .ld-table { width: 100%; border-collapse: collapse; min-width: 560px; }
  .ld-table th { text-align: left; font-size: 14px; font-weight: 600; color: var(--muted); padding: 10px 12px; border-bottom: 1px solid var(--border); }
  .ld-table td { padding: 12px; border-bottom: 1px solid #f0f1f4; vertical-align: middle; }
  .ld-table tr:last-child td { border-bottom: none; }
  .ld-row-actions { white-space: nowrap; text-align: right; }
  .ld-row-actions .ld-btn + .ld-btn { margin-left: 6px; }
  .ld-empty { text-align: center; color: var(--muted); padding: 32px 12px !important; }

  .ld-bar { height: 6px; width: 120px; background: #eceef2; border-radius: 99px; overflow: hidden; margin-bottom: 4px; }
  .ld-bar > div { height: 100%; background: var(--primary); border-radius: 99px; }

  .ld-badge { display: inline-block; padding: 3px 10px; font-size: 13px; border-radius: 99px; }
  .ld-badge.wait { background: var(--primary-soft); color: var(--primary); }
  .ld-badge.won { background: var(--ok-soft); color: var(--ok); }

  .ld-overlay { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(16, 24, 40, .5); }
  .ld-modal { width: 100%; max-width: 460px; background: var(--surface); border-radius: 16px; padding: 24px; box-shadow: 0 20px 50px rgba(16, 24, 40, .25); }
  .ld-modal p { margin: 0 0 12px; }
  .ld-list { margin: 0 0 16px; padding-left: 20px; color: var(--muted); display: flex; flex-direction: column; gap: 4px; }
  .ld-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }

  .ld-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 30; max-width: calc(100vw - 32px); padding: 12px 18px; border-radius: 12px; font-size: 15px; box-shadow: 0 8px 24px rgba(16, 24, 40, .2); }
  .ld-toast.success { background: var(--ok); color: #fff; }
  .ld-toast.error { background: var(--danger); color: #fff; }
`;
