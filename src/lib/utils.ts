import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// รวม className ของ Tailwind (ตัวที่ซ้ำกันจะให้ตัวหลังชนะ)
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
