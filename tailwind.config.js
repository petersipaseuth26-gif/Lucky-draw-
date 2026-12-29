/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class", // ไม่ให้เมนูเปลี่ยนเป็นโหมดมืดตามเครื่อง เพราะหน้าอื่นเป็นโทนสว่าง
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  corePlugins: { preflight: false }, // กันหน้าเดิมที่เขียน style เองเพี้ยน
  theme: { extend: {} },
  plugins: [],
};
