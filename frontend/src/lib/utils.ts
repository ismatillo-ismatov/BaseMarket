import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumberSpaces(value: number | string): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (Number.isNaN(num)) return "0";
  return Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatSom(value: number | string): string {
  return `${formatNumberSpaces(value)} so'm`;
}

export function formatCompactSom(value: number | string): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (Number.isNaN(num) || num === 0) return "0 so'm";
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    const formatted = (num / 1_000_000_000).toFixed(1).replace(/\.0$/, "");
    return `${formatted} mlrd so'm`;
  }
  if (abs >= 1_000_000) {
    const formatted = (num / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${formatted} mln so'm`;
  }
  return formatSom(num);
}

export function formatUZS(value: number | string): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (Number.isNaN(num)) return "0 UZS";
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(num)} UZS`;
}

