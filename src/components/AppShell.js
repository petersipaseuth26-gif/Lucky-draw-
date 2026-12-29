"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Dices, Gift, History, LayoutDashboard, MonitorPlay } from "lucide-react";
import { Sidebar, SidebarBody, SidebarLink, useSidebar } from "@/components/ui/sidebar";

// เมนูหลัก (หน้าจอแสดงผลแยกไว้ด้านล่างเพราะต้องเปิดในแท็บใหม่)
const LINKS = [
  { label: "จัดการข้อมูล", href: "/", icon: LayoutDashboard },
  { label: "สุ่มรางวัล", href: "/control", icon: Dices },
  { label: "ประวัติ", href: "/history", icon: History },
];

// โลโก้: ตอนพับเมนูจะเหลือแค่ไอคอน
function Brand() {
  const { open } = useSidebar();
  return (
    <div className="flex items-center gap-2 py-1">
      <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-[#5b4bc4] text-white">
        <Gift size={16} />
      </div>
      <motion.span
        animate={{ opacity: open ? 1 : 0, display: open ? "inline-block" : "none" }}
        className="whitespace-pre font-semibold text-neutral-800"
      >
        Lucky Draw
      </motion.span>
    </div>
  );
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // บนมือถือ: เปลี่ยนหน้าแล้วให้ปิดเมนูเต็มจอ ไม่งั้นจะบังเนื้อหา
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setOpen(false);
  }, [pathname]);

  // หน้าจอแสดงผลสำหรับโปรเจกเตอร์ต้องเต็มจอ ไม่มีแถบข้าง
  if (pathname?.startsWith("/display")) return children;

  const item = (href) =>
    `-mx-2 rounded-md px-2 ${pathname === href ? "bg-[#e4e1f8]" : "hover:bg-neutral-200"}`;
  const icon = (Icon, active) => (
    <Icon className={`h-5 w-5 flex-shrink-0 ${active ? "text-[#5b4bc4]" : "text-neutral-700"}`} />
  );

  return (
    <div
      className="flex h-screen w-full flex-col overflow-hidden md:flex-row"
      style={{ fontFamily: "var(--font-kanit), system-ui, sans-serif" }}
    >
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-10">
          <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
            <Brand />
            <nav className="mt-8 flex flex-col gap-1">
              {LINKS.map(({ label, href, icon: Icon }) => (
                <SidebarLink
                  key={href}
                  link={{ label, href, icon: icon(Icon, pathname === href) }}
                  className={item(href)}
                />
              ))}
            </nav>
          </div>
          <div>
            {/* เปิดในแท็บใหม่ เพื่อส่งไปจอโปรเจกเตอร์ */}
            <SidebarLink
              link={{ label: "เปิดจอแสดงผล", href: "/display", icon: icon(MonitorPlay, false) }}
              className={item("/display")}
              target="_blank"
              rel="noreferrer"
            />
          </div>
        </SidebarBody>
      </Sidebar>

      <div className="flex-1 overflow-y-auto bg-[#f6f7f9]">{children}</div>
    </div>
  );
}
