import { Kanit } from "next/font/google";

// ฟอนต์ไทยตัวหนาอ่านง่ายบนจอใหญ่ (หน้า /display ใช้ผ่านตัวแปร --font-kanit)
const kanit = Kanit({
  subsets: ["thai", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-kanit",
});

export const metadata = {
  title: "Lucky Draw",
  description: "ระบบสุ่มจับรางวัล",
};

// root layout: ห่อทุกหน้าในเว็บ (ต้องมี <html> และ <body>)
export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body className={kanit.variable} style={{ margin: 0 }}>
        {children}
      </body>
    </html>
  );
}
