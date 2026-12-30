// ===== PATH: app/api/sheet/route.js  [สร้างใหม่] =====
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// แปลงลิงก์ Google Sheets เป็น id + gid (รับเฉพาะ docs.google.com เพื่อกันการใช้ API นี้ดึงเว็บอื่น)
function parseSheetUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.hostname !== "docs.google.com") return null;
    const m = u.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (!m) return null;
    const gid = u.searchParams.get("gid") || u.hash.match(/gid=(\d+)/)?.[1] || "0";
    if (!/^\d+$/.test(gid)) return null;
    return { id: m[1], gid };
  } catch {
    return null;
  }
}

// ดึง CSV จากฝั่งเซิร์ฟเวอร์ เพื่อเลี่ยงข้อจำกัด CORS ของเบราว์เซอร์
export async function GET(req) {
  const raw = new URL(req.url).searchParams.get("url") || "";
  const parsed = parseSheetUrl(raw);
  if (!parsed) return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });

  const exportUrl = `https://docs.google.com/spreadsheets/d/${parsed.id}/export?format=csv&gid=${parsed.gid}`;
  try {
    const res = await fetch(exportUrl, { redirect: "follow", cache: "no-store" });
    const type = res.headers.get("content-type") || "";
    // ชีตที่ไม่ได้เปิดสาธารณะ Google จะตอบเป็นหน้า HTML ให้ล็อกอิน
    if (!res.ok || !type.includes("csv")) {
      return NextResponse.json({ error: "NOT_PUBLIC" }, { status: 403 });
    }
    const text = await res.text();
    if (text.length > 5_000_000) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413 });
    return new NextResponse(text, { headers: { "content-type": "text/csv; charset=utf-8" } });
  } catch {
    return NextResponse.json({ error: "FETCH_FAILED" }, { status: 502 });
  }
}
