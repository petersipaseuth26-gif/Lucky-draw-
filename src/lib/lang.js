// ===== PATH: src/lib/lang.js  [สร้างใหม่] =====
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LANGS, translate } from "@/lib/locales";
import { supabase } from "@/lib/supabaseClient";

const KEY = "ld_lang"; // เก็บภาษาที่เลือกไว้ใน localStorage
const LangContext = createContext(null);
const isLang = (v) => LANGS.some((l) => l.code === v);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState("th");

  // เปิดครั้งแรก: ใช้ภาษาที่เคยเลือกไว้ ถ้าไม่มีให้ใช้ภาษาเริ่มต้นของงาน (ตาราง events)
  useEffect(() => {
    let saved = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {}
    if (isLang(saved)) {
      setLangState(saved);
      return;
    }
    supabase
      .from("events")
      .select("default_language")
      .order("created_at")
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data && isLang(data.default_language)) setLangState(data.default_language);
      });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((code) => {
    if (!isLang(code)) return;
    setLangState(code);
    try {
      localStorage.setItem(KEY, code);
    } catch {}
  }, []);

  const value = useMemo(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang]
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang ต้องใช้ภายใน LangProvider");
  return ctx;
}
