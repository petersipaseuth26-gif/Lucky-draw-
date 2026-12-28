"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient"; // ถ้า export แบบ default ให้ใช้ import supabase from ...

export default function Home() {
  // ---------- state ----------
  const [prizes, setPrizes] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [logs, setLogs] = useState([]);
  const [msg, setMsg] = useState("");

  const [prizeId, setPrizeId] = useState(""); // รางวัลที่เลือกสุ่ม
  const [drawing, setDrawing] = useState(false);
  const [result, setResult] = useState(null); // ผลการสุ่มล่าสุด

  const emptyPrize = { title: "", description: "", total_quantity: 1 };
  const emptyPart = { full_name: "", ticket_code: "", contact_info: "" };
  const [newPrize, setNewPrize] = useState(emptyPrize);
  const [newPart, setNewPart] = useState(emptyPart);
  const [editPrize, setEditPrize] = useState(null); // แถวรางวัลที่กำลังแก้ไข
  const [editPart, setEditPart] = useState(null); // แถวผู้เข้าร่วมที่กำลังแก้ไข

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
    const err = p.error || a.error || l.error;
    if (err) return setMsg(err.message);
    setPrizes(p.data);
    setParticipants(a.data);
    setLogs(l.data);
    // ตั้งรางวัลเริ่มต้นใน dropdown ถ้ายังไม่ได้เลือก
    setPrizeId((cur) => cur || p.data.find((x) => x.remaining_quantity > 0)?.id || "");
  }

  useEffect(() => {
    loadAll();
  }, []);

  // ---------- สุ่มรางวัล (เรียกฟังก์ชัน draw_prize ใน Postgres ให้ atomic) ----------
  async function draw() {
    setDrawing(true);
    setMsg("");
    setResult(null);
    const { data, error } = await supabase.rpc("draw_prize", {
      p_prize_id: prizeId,
    });
    setDrawing(false);
    if (error) {
      const known = {
        PRIZE_EMPTY: "รางวัลนี้หมดแล้ว",
        NO_PARTICIPANTS: "ไม่มีผู้เข้าร่วมที่ยังไม่ได้รางวัล",
        PRIZE_NOT_FOUND: "ไม่พบรางวัลนี้",
      };
      const key = Object.keys(known).find((k) => error.message.includes(k));
      return setMsg(key ? known[key] : error.message);
    }
    setResult(data[0]);
    loadAll();
  }

  // ---------- รางวัล: เพิ่ม / แก้ไข / ลบ ----------
  async function addPrize(e) {
    e.preventDefault();
    const qty = Number(newPrize.total_quantity);
    const { error } = await supabase.from("prizes").insert({
      title: newPrize.title,
      description: newPrize.description,
      total_quantity: qty,
      remaining_quantity: qty,
    });
    if (error) return setMsg(error.message);
    setNewPrize(emptyPrize);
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
    if (error) return setMsg(error.message);
    setEditPrize(null);
    loadAll();
  }

  async function deletePrize(id) {
    if (!confirm("ลบรางวัลนี้?")) return;
    const { error } = await supabase.from("prizes").delete().eq("id", id);
    // ถ้ามีประวัติการจับอ้างอิงอยู่ foreign key จะไม่ให้ลบ
    if (error) return setMsg("ลบไม่ได้: " + error.message);
    loadAll();
  }

  // ---------- ผู้เข้าร่วม: เพิ่ม / แก้ไข / ลบ ----------
  async function addParticipant(e) {
    e.preventDefault();
    const { error } = await supabase.from("participants").insert(newPart);
    if (error) return setMsg(error.message);
    setNewPart(emptyPart);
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
    if (error) return setMsg(error.message);
    setEditPart(null);
    loadAll();
  }

  async function deleteParticipant(id) {
    if (!confirm("ลบผู้เข้าร่วมคนนี้?")) return;
    const { error } = await supabase.from("participants").delete().eq("id", id);
    if (error) return setMsg("ลบไม่ได้: " + error.message);
    loadAll();
  }

  // ---------- ส่วนแสดงผล ----------
  const waiting = participants.filter((p) => !p.is_won).length;

  return (
    <main style={s.page}>
      <h1>Lucky Draw</h1>
      {msg && <p style={s.error}>{msg}</p>}

      {/* ===== 1) สุ่มรางวัล ===== */}
      <section style={s.card}>
        <h2>สุ่มรางวัล</h2>
        <p style={s.muted}>ผู้เข้าร่วมที่ยังไม่ได้รางวัล: {waiting} คน</p>
        <div style={s.row}>
          <select
            style={s.input}
            value={prizeId}
            onChange={(e) => setPrizeId(e.target.value)}
          >
            {prizes.map((p) => (
              <option key={p.id} value={p.id} disabled={p.remaining_quantity <= 0}>
                {p.title} (เหลือ {p.remaining_quantity})
              </option>
            ))}
          </select>
          <button style={s.btnMain} onClick={draw} disabled={drawing || !prizeId}>
            {drawing ? "กำลังสุ่ม..." : "สุ่มเลย"}
          </button>
        </div>
        {result && (
          <div style={s.result}>
            <div>{result.out_prize_title}</div>
            <strong style={{ fontSize: 28 }}>{result.out_full_name}</strong>
            <div style={s.muted}>บัตร {result.out_ticket_code}</div>
          </div>
        )}
      </section>

      {/* ===== 2) รางวัล ===== */}
      <section style={s.card}>
        <h2>รางวัล</h2>
        <form onSubmit={addPrize} style={s.row}>
          <input
            style={{ ...s.input, flex: 2 }}
            placeholder="ชื่อรางวัล"
            required
            value={newPrize.title}
            onChange={(e) => setNewPrize({ ...newPrize, title: e.target.value })}
          />
          <input
            style={{ ...s.input, flex: 2 }}
            placeholder="รายละเอียด"
            value={newPrize.description}
            onChange={(e) =>
              setNewPrize({ ...newPrize, description: e.target.value })
            }
          />
          <input
            style={s.input}
            type="number"
            min="1"
            placeholder="จำนวน"
            required
            value={newPrize.total_quantity}
            onChange={(e) =>
              setNewPrize({ ...newPrize, total_quantity: e.target.value })
            }
          />
          <button style={s.btnMain}>เพิ่ม</button>
        </form>

        <table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>ชื่อรางวัล</th>
              <th style={s.th}>รายละเอียด</th>
              <th style={s.th}>ทั้งหมด</th>
              <th style={s.th}>คงเหลือ</th>
              <th style={s.th}></th>
            </tr>
          </thead>
          <tbody>
            {prizes.map((p) =>
              editPrize?.id === p.id ? (
                // แถวโหมดแก้ไข (inline)
                <tr key={p.id}>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      value={editPrize.title}
                      onChange={(e) =>
                        setEditPrize({ ...editPrize, title: e.target.value })
                      }
                    />
                  </td>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      value={editPrize.description ?? ""}
                      onChange={(e) =>
                        setEditPrize({ ...editPrize, description: e.target.value })
                      }
                    />
                  </td>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      type="number"
                      value={editPrize.total_quantity}
                      onChange={(e) =>
                        setEditPrize({ ...editPrize, total_quantity: e.target.value })
                      }
                    />
                  </td>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      type="number"
                      value={editPrize.remaining_quantity}
                      onChange={(e) =>
                        setEditPrize({
                          ...editPrize,
                          remaining_quantity: e.target.value,
                        })
                      }
                    />
                  </td>
                  <td style={s.td}>
                    <button style={s.btn} onClick={savePrize}>บันทึก</button>{" "}
                    <button style={s.btn} onClick={() => setEditPrize(null)}>
                      ยกเลิก
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={p.id}>
                  <td style={s.td}>{p.title}</td>
                  <td style={s.td}>{p.description}</td>
                  <td style={s.td}>{p.total_quantity}</td>
                  <td style={s.td}>{p.remaining_quantity}</td>
                  <td style={s.td}>
                    <button style={s.btn} onClick={() => setEditPrize(p)}>แก้ไข</button>{" "}
                    <button style={s.btnDanger} onClick={() => deletePrize(p.id)}>
                      ลบ
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </section>

      {/* ===== 3) ผู้เข้าร่วม ===== */}
      <section style={s.card}>
        <h2>ผู้เข้าร่วม ({participants.length} คน)</h2>
        <form onSubmit={addParticipant} style={s.row}>
          <input
            style={{ ...s.input, flex: 2 }}
            placeholder="ชื่อ-นามสกุล"
            required
            value={newPart.full_name}
            onChange={(e) => setNewPart({ ...newPart, full_name: e.target.value })}
          />
          <input
            style={s.input}
            placeholder="รหัสบัตร"
            required
            value={newPart.ticket_code}
            onChange={(e) =>
              setNewPart({ ...newPart, ticket_code: e.target.value })
            }
          />
          <input
            style={s.input}
            placeholder="เบอร์ติดต่อ"
            value={newPart.contact_info}
            onChange={(e) =>
              setNewPart({ ...newPart, contact_info: e.target.value })
            }
          />
          <button style={s.btnMain}>เพิ่ม</button>
        </form>

        <table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>ชื่อ</th>
              <th style={s.th}>รหัสบัตร</th>
              <th style={s.th}>ติดต่อ</th>
              <th style={s.th}>สถานะ</th>
              <th style={s.th}></th>
            </tr>
          </thead>
          <tbody>
            {participants.map((p) =>
              editPart?.id === p.id ? (
                <tr key={p.id}>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      value={editPart.full_name}
                      onChange={(e) =>
                        setEditPart({ ...editPart, full_name: e.target.value })
                      }
                    />
                  </td>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      value={editPart.ticket_code}
                      onChange={(e) =>
                        setEditPart({ ...editPart, ticket_code: e.target.value })
                      }
                    />
                  </td>
                  <td style={s.td}>
                    <input
                      style={s.input}
                      value={editPart.contact_info ?? ""}
                      onChange={(e) =>
                        setEditPart({ ...editPart, contact_info: e.target.value })
                      }
                    />
                  </td>
                  <td style={s.td}></td>
                  <td style={s.td}>
                    <button style={s.btn} onClick={savePart}>บันทึก</button>{" "}
                    <button style={s.btn} onClick={() => setEditPart(null)}>
                      ยกเลิก
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={p.id}>
                  <td style={s.td}>{p.full_name}</td>
                  <td style={s.td}>{p.ticket_code}</td>
                  <td style={s.td}>{p.contact_info}</td>
                  <td style={s.td}>{p.is_won ? "ได้รางวัลแล้ว" : "รอสุ่ม"}</td>
                  <td style={s.td}>
                    <button style={s.btn} onClick={() => setEditPart(p)}>แก้ไข</button>{" "}
                    <button
                      style={s.btnDanger}
                      onClick={() => deleteParticipant(p.id)}
                    >
                      ลบ
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </section>

      {/* ===== 4) ประวัติ ===== */}
      <section style={s.card}>
        <h2>ประวัติการจับรางวัล</h2>
        {logs.length === 0 && <p style={s.muted}>ยังไม่มีการจับรางวัล</p>}
        <ul style={{ paddingLeft: 18 }}>
          {logs.map((l) => (
            <li key={l.id}>
              {l.participants?.full_name} ({l.participants?.ticket_code}) ได้{" "}
              {l.prizes?.title}{" "}
              <span style={s.muted}>
                ({new Date(l.drawn_at).toLocaleString("th-TH")})
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

// ---------- style พื้นฐาน ----------
const s = {
  page: { maxWidth: 900, margin: "0 auto", padding: 24, fontFamily: "sans-serif" },
  card: { border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 20 },
  row: { display: "flex", gap: 8, marginBottom: 12 },
  input: { padding: 8, border: "1px solid #bbb", borderRadius: 4, flex: 1, minWidth: 0 },
  table: { width: "100%", borderCollapse: "collapse" },
  th: { textAlign: "left", borderBottom: "2px solid #ddd", padding: 8 },
  td: { borderBottom: "1px solid #eee", padding: 8 },
  btn: { padding: "6px 10px", cursor: "pointer" },
  btnMain: {
    padding: "8px 16px",
    background: "#e4405f",
    color: "#fff",
    border: "none",
    borderRadius: 4,
    cursor: "pointer",
  },
  btnDanger: { padding: "6px 10px", color: "#c00", cursor: "pointer" },
  result: {
    marginTop: 12,
    padding: 20,
    textAlign: "center",
    background: "#fff8e1",
    border: "2px dashed #e0a800",
    borderRadius: 8,
  },
  error: { color: "#c00" },
  muted: { color: "#777", fontSize: 14 },
};
