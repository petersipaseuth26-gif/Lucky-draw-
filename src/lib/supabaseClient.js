import { createClient } from "@supabase/supabase-js";

// ใช้ anon key เพราะหน้าเหล่านี้ทำงานฝั่ง browser
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);
