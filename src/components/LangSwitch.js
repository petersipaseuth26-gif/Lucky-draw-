// ===== PATH: src/components/LangSwitch.js  [สร้างใหม่] =====
"use client";

import { LANGS } from "@/lib/locales";
import { useLang } from "@/lib/lang";

// ปุ่มสลับภาษา LA / TH / EN
export default function LangSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div className="lang-switch" role="group" aria-label={t("lang_label")}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          title={l.label}
          aria-pressed={lang === l.code}
          onClick={() => setLang(l.code)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
