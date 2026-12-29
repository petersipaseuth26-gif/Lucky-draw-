import "./globals.css";
import { Kanit } from "next/font/google";
import AppShell from "@/components/AppShell";

// ฟอนต์ไทยตัวหนาอ่านง่ายบนจอใหญ่ (ใช้ผ่านตัวแปร --font-kanit)
const kanit = Kanit({
  subsets: ["thai", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-kanit",
});

export const metadata = {
  title: "Lucky Draw",
  description: "ระบบสุ่มจับรางวัล",
};

// root layout: ห่อทุกหน้าด้วยแถบเมนูข้าง (ยกเว้นหน้า /display ซึ่ง AppShell ข้ามให้เอง)
export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body className={kanit.variable} style={{ margin: 0 }}>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
