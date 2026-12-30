// ===== PATH: app/control/page.js  [แทนที่ไฟล์เดิม] =====
import { redirect } from "next/navigation";

// หน้าควบคุมเดิมรวมเข้ากับหน้า /draw แล้ว
export default function Control() {
  redirect("/draw");
}
