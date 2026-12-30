// ===== PATH: src/lib/db.js  [สร้างใหม่] =====
// Supabase ส่งข้อมูลได้ครั้งละ 1,000 แถว จึงดึงทีละหน้าจนครบ
// buildQuery ต้องคืน query ใหม่ทุกครั้ง เช่น () => supabase.from("participants").select("*").order("id")
export async function fetchAll(buildQuery, pageSize = 1000) {
  const all = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}
