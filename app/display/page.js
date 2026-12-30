// ===== PATH: app/display/page.js  [แทนที่ไฟล์เดิม] =====
import { redirect } from "next/navigation";

// จอแสดงผลเดิม = หน้า /draw แบบดูอย่างเดียว (ซ่อนแผงควบคุม)
export default function Display() {
  redirect("/draw?view=1");
}
