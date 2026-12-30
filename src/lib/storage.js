// ===== PATH: src/lib/storage.js  [สร้างใหม่] =====
import { supabase } from "@/lib/supabaseClient";

export const BUCKET = "event-assets";
const MAX_MB = 5;

const RULES = {
  image: { types: ["image/jpeg", "image/png", "image/webp", "image/gif"], folder: "bg" },
  audio: { types: ["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/ogg"], folder: "sound" },
};

// ตรวจไฟล์ก่อนอัปโหลด คืน "type" | "size" | null (null = ผ่าน)
export function validateFile(file, kind) {
  if (!RULES[kind].types.includes(file.type)) return "type";
  if (file.size > MAX_MB * 1024 * 1024) return "size";
  return null;
}
export const MAX_UPLOAD_MB = MAX_MB;

// อัปโหลดขึ้น Supabase Storage แล้วคืน public URL (ตั้งชื่อไฟล์ใหม่เอง เพราะชื่อภาษาไทย/ลาวใช้เป็น key ไม่ได้)
export async function uploadAsset(file, kind) {
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
  const path = `${RULES[kind].folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
