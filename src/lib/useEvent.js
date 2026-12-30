// ===== PATH: src/lib/useEvent.js  [สร้างใหม่] =====
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export const DEFAULT_EVENT = {
  id: null,
  title: "Lucky Draw",
  subtitle: "",
  bg_image_url: null,
  bg_overlay_opacity: 0.5,
  spin_sound_url: "preset:tick",
  win_sound_url: "preset:fanfare",
  default_language: "th",
};

// โหลดการตั้งค่างาน (ตาราง events แถวแรก) และโหลดใหม่เมื่อกลับมาที่แท็บนี้
export function useEvent() {
  const [event, setEvent] = useState(DEFAULT_EVENT);
  const [missing, setMissing] = useState(false); // true = ยังไม่ได้รัน SQL (ไม่มีตาราง events)

  const reload = useCallback(async () => {
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (error) {
      setMissing(true);
      return null;
    }
    setMissing(false);
    if (data) {
      const next = { ...DEFAULT_EVENT, ...data, bg_overlay_opacity: Number(data.bg_overlay_opacity) };
      setEvent(next);
      return next;
    }
    return null;
  }, []);

  useEffect(() => {
    reload();
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return { event, missing, reload };
}
