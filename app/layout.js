// ===== PATH: app/layout.js  [แทนที่ไฟล์เดิม] =====
import "./globals.css";
import { Noto_Sans_Lao, Noto_Sans_Thai } from "next/font/google";
import AppShell from "@/components/AppShell";
import { LangProvider } from "@/lib/lang";

// โหลด Google Fonts: Noto Sans Thai และ Noto Sans Lao ให้ ไทย / ລາວ / อังกฤษ แสดงผลไม่เพี้ยน
const thai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-thai",
});
const lao = Noto_Sans_Lao({
  subsets: ["lao", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-lao",
});

export const metadata = {
  title: "Lucky Draw",
  description: "ระบบสุ่มรางวัล · Lucky Draw",
};

// root layout: ห่อทุกหน้าด้วยตัวจัดภาษาและแถบเมนูข้าง (หน้า /draw ซ่อนแถบเมนูเอง)
export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body className={`${thai.variable} ${lao.variable}`} style={{ margin: 0 }}>
        <LangProvider>
          <AppShell>{children}</AppShell>
        </LangProvider>
      </body>
    </html>
  );
}
