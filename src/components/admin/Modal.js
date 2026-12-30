// ===== PATH: src/components/admin/Modal.js  [สร้างใหม่] =====
"use client";

import { useEffect } from "react";

// หน้าต่างยืนยันกลางจอ: กด Esc หรือคลิกพื้นหลังเพื่อปิด
export default function Modal({ title, children, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="ld-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ld-modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
