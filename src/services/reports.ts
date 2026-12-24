import { all, get, type DB } from "../db";
import { today } from "../lib/format";
import { ACC, accountBalance, profitSummary } from "./accounting";
import { inventoryValue } from "./inventory";
import type { Product } from "./master";
import { listOrders } from "./orders";

export interface OutstandingRow {
  id: number;
  order_no: string;
  party_name: string;
  order_date: string;
  total: number;
  settled: number;
  outstanding: number;
  days: number;
}

function outstanding(db: DB, kind: "sales" | "purchase"): OutstandingRow[] {
  const s = kind === "sales";
  const table = s ? "sales_orders" : "purchase_orders";
  const party = s ? "customers" : "suppliers";
  const partyCol = s ? "customer_id" : "supplier_id";
  const settled = s ? "received_amount" : "paid_amount";
  const status = s ? "shipped" : "received";
  return all<OutstandingRow>(
    db,
    `SELECT o.id, o.order_no, p.name AS party_name, o.order_date, o.total, o.${settled} AS settled,
            o.total - o.${settled} AS outstanding,
            CAST(julianday(?) - julianday(o.order_date) AS INTEGER) AS days
     FROM ${table} o JOIN ${party} p ON p.id = o.${partyCol}
     WHERE o.status = '${status}' AND o.total > o.${settled}
     ORDER BY o.order_date, o.id`,
    today(),
  );
}

export const receivables = (db: DB) => outstanding(db, "sales");
export const payables = (db: DB) => outstanding(db, "purchase");

export function agingBuckets(rows: OutstandingRow[]) {
  const buckets = { "0-30 天": 0, "31-60 天": 0, "61-90 天": 0, "90 天以上": 0 };
  for (const r of rows) {
    const key = r.days <= 30 ? "0-30 天" : r.days <= 60 ? "31-60 天" : r.days <= 90 ? "61-90 天" : "90 天以上";
    buckets[key] += r.outstanding;
  }
  return buckets;
}

export function lowStock(db: DB): Product[] {
  return all<Product>(
    db,
    "SELECT * FROM products WHERE active = 1 AND stock_qty <= safety_stock ORDER BY stock_qty - safety_stock, sku",
  );
}

export function monthlySales(db: DB, months = 6) {
  return all<{ month: string; total: number; count: number }>(
    db,
    `SELECT substr(order_date, 1, 7) AS month, SUM(subtotal) AS total, COUNT(*) AS count
     FROM sales_orders WHERE status = 'shipped'
     GROUP BY month ORDER BY month DESC LIMIT ?`,
    months,
  ).reverse();
}

export function topCustomers(db: DB, limit = 5) {
  return all<{ name: string; total: number; count: number }>(
    db,
    `SELECT c.name, SUM(o.subtotal) AS total, COUNT(*) AS count
     FROM sales_orders o JOIN customers c ON c.id = o.customer_id
     WHERE o.status = 'shipped' GROUP BY c.id ORDER BY total DESC LIMIT ?`,
    limit,
  );
}

export function topProducts(db: DB, limit = 5) {
  return all<{ name: string; qty: number; revenue: number; cost: number }>(
    db,
    `SELECT p.name, SUM(i.qty) AS qty, SUM(i.amount) AS revenue, CAST(ROUND(SUM(i.qty * i.unit_cost)) AS INTEGER) AS cost
     FROM sales_order_items i
     JOIN sales_orders o ON o.id = i.order_id
     JOIN products p ON p.id = i.product_id
     WHERE o.status = 'shipped' GROUP BY p.id ORDER BY revenue DESC LIMIT ?`,
    limit,
  );
}

export function dashboard(db: DB) {
  const month = today().slice(0, 7);
  const count = (table: string) => get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${table}`)!.n;
  const monthSales = get<{ total: number; count: number }>(
    db,
    `SELECT COALESCE(SUM(subtotal), 0) AS total, COUNT(*) AS count
     FROM sales_orders WHERE status = 'shipped' AND substr(order_date, 1, 7) = ?`,
    month,
  )!;
  return {
    month,
    customers: count("customers"),
    suppliers: count("suppliers"),
    products: count("products"),
    monthSales,
    receivable: accountBalance(db, ACC.receivable),
    payable: accountBalance(db, ACC.payable),
    cash: accountBalance(db, ACC.cash) + accountBalance(db, ACC.bank),
    inventoryValue: inventoryValue(db),
    profit: profitSummary(db),
    pendingSales: listOrders(db, "sales", { status: "draft" }).length,
    pendingPurchases: listOrders(db, "purchase", { status: "draft" }).length,
    lowStock: lowStock(db),
    recentSales: listOrders(db, "sales").slice(0, 5),
    recentPurchases: listOrders(db, "purchase").slice(0, 5),
    monthlySales: monthlySales(db),
  };
}
