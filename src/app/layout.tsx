import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Random Lucky Draw',
  description: 'ระบบสุ่มรางวัล Next.js + Supabase',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th">
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased">
        {children}
      </body>
    </html>
  );
}
