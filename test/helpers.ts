import { createApp } from "../src/app";
import { openDb, type DB } from "../src/db";
import { createUser } from "../src/lib/auth";
import { createParty, createProduct } from "../src/services/master";

export async function setup() {
  const db = openDb(":memory:");
  const adminId = await createUser(db, { username: "admin", password: "admin1234", name: "管理員", role: "admin" });
  await createUser(db, { username: "viewer", password: "viewer1234", name: "檢視者", role: "viewer" });
  const app = createApp(db);
  return { db, app, adminId };
}

export function basicData(db: DB) {
  const party = { tax_id: null, contact: null, phone: null, email: null, address: null, note: null };
  const customerId = createParty(db, "customers", { code: "C001", name: "測試客戶", ...party });
  const supplierId = createParty(db, "suppliers", { code: "S001", name: "測試供應商", ...party });
  const productId = createProduct(db, {
    sku: "P-1",
    name: "測試商品",
    category: null,
    unit: "個",
    sale_price: 200,
    safety_stock: 5,
    cost_price: 0,
    active: 1,
  });
  return { customerId, supplierId, productId };
}

export const ORIGIN = { Origin: "http://localhost" };

export function form(data: Record<string, string | string[]>) {
  const fd = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return fd;
}

export async function loginCookie(app: ReturnType<typeof createApp>, username: string, password: string) {
  const res = await app.request("/login", {
    method: "POST",
    headers: { ...ORIGIN, "content-type": "application/x-www-form-urlencoded" },
    body: form({ username, password }),
  });
  const cookie = res.headers.get("set-cookie") ?? "";
  return cookie.split(";")[0]!;
}
