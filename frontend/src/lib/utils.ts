import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatUZS(value: number | string): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (Number.isNaN(num)) return "0 UZS";
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(num)} UZS`;
}
