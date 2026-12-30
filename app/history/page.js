// ===== PATH: app/history/page.js  [แทนที่ไฟล์เดิม] =====
import { redirect } from "next/navigation";

// ประวัติย้ายไปเป็นแท็บในหน้าจัดการ
export default function History() {
  redirect("/admin#history");
}
