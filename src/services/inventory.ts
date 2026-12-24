import { all, get, insert, run, tx, type DB } from "../db";
import { BizError } from "../lib/errors";
import { today } from "../lib/format";
import { ACC, postJournal } from "./accounting";
import { getProduct } from "./master";

export type MovementType = "purchase" | "sale" | "adjust";

export interface Movement {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  type: MovementType;
  qty: number;
  unit_cost: number;
  ref_no: string | null;
  note: string | null;
  user_name: string | null;
  created_at: string;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function stockIn(
  db: DB,
  productId: number,
  qty: number,
  unitCost: number,
  type: MovementType,
  refNo: string | null,
  userId: number | null,
  note: string | null = null,
) {
  const p = getProduct(db, productId);
  const newQty = p.stock_qty + qty;
  const newCost = newQty > 0 ? (p.stock_qty * p.cost_price + qty * unitCost) / newQty : unitCost;
  run(db, "UPDATE products SET stock_qty = ?, cost_price = ? WHERE id = ?", newQty, round4(newCost), productId);
  insert(
    db,
    "INSERT INTO stock_movements (product_id, type, qty, unit_cost, ref_no, note, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    productId,
    type,
    qty,
    unitCost,
    refNo,
    note,
    userId,
  );
}

export function stockOut(
  db: DB,
  productId: number,
  qty: number,
  type: MovementType,
  refNo: string | null,
  userId: number | null,
  note: string | null = null,
): { unitCost: number; value: number } {
  const p = getProduct(db, productId);
  if (p.stock_qty < qty) {
    throw new BizError(`「${p.name}」庫存不足（現有 ${p.stock_qty}${p.unit}，需要 ${qty}${p.unit}）`);
  }
  run(db, "UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?", qty, productId);
  insert(
    db,
    "INSERT INTO stock_movements (product_id, type, qty, unit_cost, ref_no, note, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    productId,
    type,
    -qty,
    p.cost_price,
    refNo,
    note,
    userId,
  );
  return { unitCost: p.cost_price, value: Math.round(qty * p.cost_price) };
}

export function adjustStock(db: DB, input: { productId: number; qty: number; note: string }, userId: number) {
  if (!Number.isInteger(input.qty) || input.qty === 0) throw new BizError("調整數量須為非零整數");
  if (!input.note.trim()) throw new BizError("請填寫調整原因");
  tx(db, () => {
    const p = getProduct(db, input.productId);
    let value: number;
    if (input.qty > 0) {
      stockIn(db, p.id, input.qty, p.cost_price, "adjust", null, userId, input.note);
      value = Math.round(input.qty * p.cost_price);
    } else {
      value = stockOut(db, p.id, -input.qty, "adjust", null, userId, input.note).value;
    }
    if (value > 0) {
      const gain = input.qty > 0;
      postJournal(db, {
        date: today(),
        description: `庫存調整：${p.name}（${input.note}）`,
        lines: [
          { account: ACC.inventory, debit: gain ? value : 0, credit: gain ? 0 : value },
          { account: ACC.inventoryLoss, debit: gain ? 0 : value, credit: gain ? value : 0 },
        ],
      });
    }
  });
}

export function listMovements(db: DB, opts: { productId?: number; limit?: number } = {}): Movement[] {
  return all<Movement>(
    db,
    `SELECT m.*, p.sku, p.name AS product_name, p.unit, u.name AS user_name
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.user_id
     WHERE (? IS NULL OR m.product_id = ?)
     ORDER BY m.id DESC LIMIT ?`,
    opts.productId ?? null,
    opts.productId ?? null,
    opts.limit ?? 200,
  );
}

export function inventoryValue(db: DB): number {
  return Math.round(
    get<{ v: number }>(db, "SELECT COALESCE(SUM(stock_qty * cost_price), 0) AS v FROM products")!.v,
  );
}
