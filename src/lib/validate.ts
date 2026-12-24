import { BizError } from "./errors";

export type Body = Record<string, unknown>;

export function text(v: unknown): string {
  if (Array.isArray(v)) v = v[0];
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function reqStr(v: unknown, label: string, max = 100): string {
  const s = text(v);
  if (!s) throw new BizError(`請填寫${label}`);
  if (s.length > max) throw new BizError(`${label}長度不可超過 ${max} 字`);
  return s;
}

export function optStr(v: unknown, label: string, max = 200): string | null {
  const s = text(v);
  if (!s) return null;
  if (s.length > max) throw new BizError(`${label}長度不可超過 ${max} 字`);
  return s;
}

export function intVal(v: unknown, label: string, min = 0, max = 1_000_000_000): number {
  const s = text(v);
  if (s === "") throw new BizError(`請填寫${label}`);
  const n = Number(s);
  if (!Number.isInteger(n)) throw new BizError(`${label}必須是整數`);
  if (n < min || n > max) throw new BizError(`${label}必須介於 ${min} 到 ${max} 之間`);
  return n;
}

export function optInt(v: unknown, label: string, fallback: number, min = 0): number {
  return text(v) === "" ? fallback : intVal(v, label, min);
}

export function dateVal(v: unknown, label: string): string {
  const s = text(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) {
    throw new BizError(`${label}格式錯誤，請使用 YYYY-MM-DD`);
  }
  return s;
}

export function toList(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  return (Array.isArray(v) ? v : [v]).map((x) => text(x));
}

export function idVal(v: unknown): number {
  const n = Number(text(v));
  if (!Number.isInteger(n) || n <= 0) throw new BizError("找不到資料", 404);
  return n;
}
