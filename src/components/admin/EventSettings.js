// ===== PATH: src/components/admin/EventSettings.js  [สร้างใหม่] =====
"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useLang } from "@/lib/lang";
import { LANGS } from "@/lib/locales";
import { SPIN_PRESETS, WIN_PRESETS, previewSpin, previewWin } from "@/lib/sound";
import { MAX_UPLOAD_MB, uploadAsset, validateFile } from "@/lib/storage";

// เลือกเสียงจาก Preset หรืออัปโหลด .mp3 เอง
function SoundPicker({ label, value, onChange, presets, onPreview, notify }) {
  const { t } = useLang();
  const fileRef = useRef(null);
  const isPreset = String(value || "").startsWith("preset:");
  const [lastCustom, setLastCustom] = useState(isPreset ? "" : value);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const bad = validateFile(file, "audio");
    if (bad) return notify("error", bad === "type" ? t("err_file_type") : t("err_file_size", { mb: MAX_UPLOAD_MB }));
    try {
      const url = await uploadAsset(file, "audio");
      setLastCustom(url);
      onChange(url);
      notify("success", t("ev_uploaded_hint"));
    } catch (err) {
      notify("error", t("err_upload", { msg: err.message }));
    }
  }

  return (
    <div className="ld-field">
      <span>{label}</span>
      <div className="ld-sound">
        <select
          className="ld-input"
          value={isPreset ? value : "custom"}
          onChange={(e) => {
            if (e.target.value !== "custom") return onChange(e.target.value);
            lastCustom ? onChange(lastCustom) : fileRef.current?.click();
          }}
        >
          {presets.map((p) => (
            <option key={p} value={`preset:${p}`}>{t(`preset_${p}`)}</option>
          ))}
          <option value="custom">{t("ev_sound_custom")}</option>
        </select>
        <button type="button" className="ld-btn ld-btn-sm" onClick={() => fileRef.current?.click()}>
          {t("ev_sound_upload")}
        </button>
        <button type="button" className="ld-btn ld-btn-sm" onClick={() => onPreview(value)}>
          ▶ {t("ev_sound_preview")}
        </button>
        <input ref={fileRef} type="file" accept="audio/*" hidden onChange={onFile} />
      </div>
    </div>
  );
}

export default function EventSettings({ event, missing, reload, notify }) {
  const { t } = useLang();
  const [form, setForm] = useState(event);
  const [saving, setSaving] = useState(false);
  const bgRef = useRef(null);

  useEffect(() => setForm(event), [event]);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function onBg(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const bad = validateFile(file, "image");
    if (bad) return notify("error", bad === "type" ? t("err_file_type") : t("err_file_size", { mb: MAX_UPLOAD_MB }));
    try {
      set({ bg_image_url: await uploadAsset(file, "image") });
      notify("success", t("ev_uploaded_hint"));
    } catch (err) {
      notify("error", t("err_upload", { msg: err.message }));
    }
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: form.title.trim() || "Lucky Draw",
      subtitle: form.subtitle ?? "",
      bg_image_url: form.bg_image_url || null,
      bg_overlay_opacity: Number(form.bg_overlay_opacity),
      spin_sound_url: form.spin_sound_url || "preset:none",
      win_sound_url: form.win_sound_url || "preset:none",
      default_language: form.default_language,
    };
    const { error } = form.id
      ? await supabase.from("events").update(payload).eq("id", form.id)
      : await supabase.from("events").insert(payload);
    setSaving(false);
    if (error) return notify("error", error.message);
    notify("success", t("common_saved"));
    reload();
  }

  return (
    <section className="ld-card">
      {missing && <p className="ld-warn-box">{t("ev_no_table")}</p>}
      <form onSubmit={save} className="ld-settings">
        <div className="ld-settings-fields">
          <label className="ld-field">
            <span>{t("ev_title")}</span>
            <input className="ld-input" value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="ld-field">
            <span>{t("ev_subtitle")}</span>
            <input className="ld-input" value={form.subtitle ?? ""} onChange={(e) => set({ subtitle: e.target.value })} />
          </label>
          <label className="ld-field">
            <span>{t("ev_lang")}</span>
            <select className="ld-input" value={form.default_language} onChange={(e) => set({ default_language: e.target.value })}>
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </label>

          <div className="ld-field">
            <span>{t("ev_bg")}</span>
            <div className="ld-sound">
              <button type="button" className="ld-btn ld-btn-sm" onClick={() => bgRef.current?.click()}>
                {t("ev_bg_upload")}
              </button>
              {form.bg_image_url && (
                <button type="button" className="ld-btn ld-btn-sm ld-btn-text-danger" onClick={() => set({ bg_image_url: null })}>
                  {t("ev_bg_remove")}
                </button>
              )}
              <input ref={bgRef} type="file" accept="image/*" hidden onChange={onBg} />
            </div>
          </div>

          <label className="ld-field">
            <span>{t("ev_overlay")}: {Math.round(Number(form.bg_overlay_opacity) * 100)}%</span>
            <input
              type="range" min="0" max="1" step="0.05"
              value={form.bg_overlay_opacity}
              onChange={(e) => set({ bg_overlay_opacity: e.target.value })}
            />
          </label>

          <SoundPicker label={t("ev_spin_sound")} value={form.spin_sound_url} presets={SPIN_PRESETS}
            onChange={(v) => set({ spin_sound_url: v })} onPreview={previewSpin} notify={notify} />
          <SoundPicker label={t("ev_win_sound")} value={form.win_sound_url} presets={WIN_PRESETS}
            onChange={(v) => set({ win_sound_url: v })} onPreview={previewWin} notify={notify} />

          <div>
            <button className="ld-btn ld-btn-primary" disabled={saving}>
              {saving ? t("common_loading") : t("common_save")}
            </button>
          </div>
        </div>

        {/* ตัวอย่างหน้าจอ: เห็นผลของรูปพื้นหลังและความเข้มก่อนบันทึก */}
        <div className="ld-preview-wrap">
          <span className="ld-muted">{t("ev_preview_title")}</span>
          <div
            className="ld-preview"
            style={{ backgroundImage: form.bg_image_url ? `url("${form.bg_image_url}")` : undefined }}
          >
            <div className="ld-preview-shade" style={{ background: `rgba(8,10,28,${Number(form.bg_overlay_opacity)})` }} />
            <div className="ld-preview-text">
              <strong>{form.title || "Lucky Draw"}</strong>
              {form.subtitle && <span>{form.subtitle}</span>}
            </div>
          </div>
        </div>
      </form>
    </section>
  );
}
