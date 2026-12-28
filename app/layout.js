export const metadata = {
  title: "Lucky Draw",
  description: "ระบบสุ่มจับรางวัล",
};

// root layout: ห่อทุกหน้าในเว็บ (ต้องมี <html> และ <body>)
export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
