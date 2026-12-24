import { all, get, insert, run, type DB } from "../db";
import { BizError } from "../lib/errors";
import { intVal, optInt, optStr, reqStr, toList, type Body } from "../lib/validate";

export type PartyKind = "customers" | "suppliers";

export const PARTY_LABEL: Record<PartyKind, string> = { customers: "客戶", suppliers: "供應商" };

export interface Party {
  id: number;
  code: string;
  name: string;
  tax_id: string | null;
  contact: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  created_at: string;
}

export type PartyInput = Omit<Party, "id" | "created_at">;

export function parsePartyInput(body: Body): PartyInput {
  const taxId = optStr(body.tax_id, "統一編號", 8);
  if (taxId && !/^\d{8}$/.test(taxId)) throw new BizError("統一編號須為 8 碼數字");
  const email = optStr(body.email, "電子郵件", 100);
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) throw new BizError("電子郵件格式錯誤");
  return {
    code: reqStr(body.code, "代碼", 30),
    name: reqStr(body.name, "名稱", 100),
    tax_id: taxId,
    contact: optStr(body.contact, "聯絡人", 50),
    phone: optStr(body.phone, "電話", 30),
    email,
    address: optStr(body.address, "地址", 200),
    note: optStr(body.note, "備註", 500),
  };
}

export function listParties(db: DB, kind: PartyKind, q = ""): Party[] {
  const like = `%${q}%`;
  return all<Party>(
    db,
    `SELECT * FROM ${kind} WHERE code LIKE ? OR name LIKE ? OR IFNULL(tax_id,'') LIKE ? ORDER BY code`,
    like,
    like,
    like,
  );
}

export function getParty(db: DB, kind: PartyKind, id: number): Party {
  const row = get<Party>(db, `SELECT * FROM ${kind} WHERE id = ?`, id);
  if (!row) throw new BizError(`找不到${PARTY_LABEL[kind]}`, 404);
  return row;
}

export function createParty(db: DB, kind: PartyKind, p: PartyInput): number {
  return insert(
    db,
    `INSERT INTO ${kind} (code, name, tax_id, contact, phone, email, address, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    p.code,
    p.name,
    p.tax_id,
    p.contact,
    p.phone,
    p.email,
    p.address,
    p.note,
  );
}

export function updateParty(db: DB, kind: PartyKind, id: number, p: PartyInput) {
  getParty(db, kind, id);
  run(
    db,
    `UPDATE ${kind} SET code = ?, name = ?, tax_id = ?, contact = ?, phone = ?, email = ?, address = ?, note = ? WHERE id = ?`,
    p.code,
    p.name,
    p.tax_id,
    p.contact,
    p.phone,
    p.email,
    p.address,
    p.note,
    id,
  );
}

export function deleteParty(db: DB, kind: PartyKind, id: number) {
  getParty(db, kind, id);
  run(db, `DELETE FROM ${kind} WHERE id = ?`, id);
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string | null;
  unit: string;
  cost_price: number;
  sale_price: number;
  stock_qty: number;
  safety_stock: number;
  active: number;
  created_at: string;
}

export interface ProductInput {
  sku: string;
  name: string;
  category: string | null;
  unit: string;
  sale_price: number;
  safety_stock: number;
  active: number;
}

export function parseProductInput(body: Body): ProductInput & { cost_price: number } {
  return {
    sku: reqStr(body.sku, "料號", 40),
    name: reqStr(body.name, "品名", 100),
    category: optStr(body.category, "分類", 50),
    unit: optStr(body.unit, "單位", 10) ?? "個",
    sale_price: intVal(body.sale_price, "售價", 0),
    safety_stock: optInt(body.safety_stock, "安全庫存", 0),
    cost_price: optInt(body.cost_price, "參考成本", 0),
    active: body.active === undefined || body.active === true || toList(body.active).includes("1") ? 1 : 0,
  };
}

export function listProducts(db: DB, opts: { q?: string; activeOnly?: boolean } = {}): Product[] {
  const like = `%${opts.q ?? ""}%`;
  return all<Product>(
    db,
    `SELECT * FROM products WHERE (sku LIKE ? OR name LIKE ? OR IFNULL(category,'') LIKE ?) ${
      opts.activeOnly ? "AND active = 1" : ""
    } ORDER BY sku`,
    like,
    like,
    like,
  );
}

export function getProduct(db: DB, id: number): Product {
  const row = get<Product>(db, "SELECT * FROM products WHERE id = ?", id);
  if (!row) throw new BizError("找不到商品", 404);
  return row;
}

export function createProduct(db: DB, p: ProductInput & { cost_price: number }): number {
  return insert(
    db,
    `INSERT INTO products (sku, name, category, unit, cost_price, sale_price, safety_stock, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    p.sku,
    p.name,
    p.category,
    p.unit,
    p.cost_price,
    p.sale_price,
    p.safety_stock,
    p.active,
  );
}

export function updateProduct(db: DB, id: number, p: ProductInput & { cost_price?: number }) {
  const current = getProduct(db, id);
  const cost = current.stock_qty === 0 && p.cost_price !== undefined ? p.cost_price : current.cost_price;
  run(
    db,
    `UPDATE products SET sku = ?, name = ?, category = ?, unit = ?, cost_price = ?, sale_price = ?, safety_stock = ?, active = ?
     WHERE id = ?`,
    p.sku,
    p.name,
    p.category,
    p.unit,
    cost,
    p.sale_price,
    p.safety_stock,
    p.active,
    id,
  );
}

export function deleteProduct(db: DB, id: number) {
  const p = getProduct(db, id);
  if (p.stock_qty !== 0) throw new BizError("商品尚有庫存，無法刪除；可改為停用");
  run(db, "DELETE FROM products WHERE id = ?", id);
}
