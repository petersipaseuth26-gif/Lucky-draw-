// ===== PATH: app/page.js  [แทนที่ไฟล์เดิม] =====
import { redirect } from "next/navigation";

// หน้าแรกส่งไปหน้าจัดการ
export default function Home() {
  redirect("/admin");
}
