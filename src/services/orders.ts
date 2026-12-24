import { all, get, insert, run, tx, type DB } from "../db";
import { BizError } from "../lib/errors";
import { calcTax, today } from "../lib/format";
import { dateVal, idVal, intVal, optStr, text, toList, type Body } from "../lib/validate";
import { ACC, postJournal } from "./accounting";
import { stockIn, stockOut } from "./inventory";
import { getProduct } from "./master";

export type OrderKind = "purchase" | "sales";
export type PaymentMethod = "cash" | "bank" | "check";

export const ORDER_CFG = {
  purchase: {
    table: "purchase_orders",
    items: "purchase_order_items",
    partyTable: "suppliers",
    partyCol: "supplier_id",
    settledCol: "paid_amount",
    prefix: "PO",
    label: "採購單",
    partyLabel: "供應商",
    doneStatus: "received",
  },
  sales: {
    table: "sales_orders",
    items: "sales_order_items",
    partyTable: "customers",
    partyCol: "customer_id",
    settledCol: "received_amount",
    prefix: "SO",
    label: "銷貨單",
    partyLabel: "客戶",
    doneStatus: "shipped",
  },
} as const;

export interface OrderItemInput {
  productId: number;
  qty: number;
  unitPrice: number;
}

export interface OrderInput {
  partyId: number;
  orderDate: string;
  note: string | null;
  items: OrderItemInput[];
}

export interface Order {
  id: number;
  order_no: string;
  party_id: number;
  party_name: string;
  order_date: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  settled_amount: number;
  note: string | null;
  created_at: string;
}

export interface OrderItem {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  unit: string;
  qty: number;
  unit_price: number;
  amount: number;
}

export interface Payment {
  id: number;
  amount: number;
  method: PaymentMethod;
  paid_at: string;
  note: string | null;
  created_at: string;
}

export interface OrderDetail extends Order {
  items: OrderItem[];
  payments: Payment[];
}

export function parseOrderForm(body: Body): OrderInput {
  const productIds = toList(body.product_id);
  const qtys = toList(body.qty);
  const prices = toList(body.unit_price);
  const items: OrderItemInput[] = [];
  productIds.forEach((pid, i) => {
    if (!pid) return;
    items.push({
      productId: idVal(pid),
      qty: intVal(qtys[i], `第 ${i + 1} 列數量`, 1, 1_000_000),
      unitPrice: intVal(prices[i], `第 ${i + 1} 列單價`, 0),
    });
  });
  return {
    partyId: text(body.party_id) ? idVal(body.party_id) : 0,
    orderDate: dateVal(body.order_date || today(), "單據日期"),
    note: optStr(body.note, "備註", 500),
    items,
  };
}

export function parseOrderJson(body: Body): OrderInput {
  const rawItems = Array.isArray(body.items) ? (body.items as Body[]) : [];
  return {
    partyId: text(body.partyId) ? idVal(body.partyId) : 0,
    orderDate: dateVal(body.orderDate || today(), "單據日期"),
    note: optStr(body.note, "備註", 500),
    items: rawItems.map((it, i) => ({
      productId: idVal(it.productId),
      qty: intVal(it.qty, `第 ${i + 1} 列數量`, 1, 1_000_000),
      unitPrice: intVal(it.unitPrice, `第 ${i + 1} 列單價`, 0),
    })),
  };
}

function nextOrderNo(db: DB, kind: OrderKind, date: string): string {
  const cfg = ORDER_CFG[kind];
  const base = `${cfg.prefix}${date.replaceAll("-", "")}-`;
  const row = get<{ no: string }>(
    db,
    `SELECT order_no AS no FROM ${cfg.table} WHERE order_no LIKE ? ORDER BY order_no DESC LIMIT 1`,
    `${base}%`,
  );
  const seq = row ? Number(row.no.slice(base.length)) + 1 : 1;
  return `${base}${String(seq).padStart(3, "0")}`;
}

function selectOrders(kind: OrderKind) {
  const c = ORDER_CFG[kind];
  return `SELECT o.id, o.order_no, o.${c.partyCol} AS party_id, p.name AS party_name, o.order_date, o.status,
            o.subtotal, o.tax, o.total, o.${c.settledCol} AS settled_amount, o.note, o.created_at
          FROM ${c.table} o JOIN ${c.partyTable} p ON p.id = o.${c.partyCol}`;
}

export function listOrders(db: DB, kind: OrderKind, opts: { status?: string; q?: string } = {}): Order[] {
  const like = `%${opts.q ?? ""}%`;
  return all<Order>(
    db,
    `${selectOrders(kind)}
     WHERE (? = '' OR o.status = ?) AND (o.order_no LIKE ? OR p.name LIKE ?)
     ORDER BY o.order_date DESC, o.id DESC LIMIT 300`,
    opts.status ?? "",
    opts.status ?? "",
    like,
    like,
  );
}

export function getOrder(db: DB, kind: OrderKind, id: number): OrderDetail {
  const cfg = ORDER_CFG[kind];
  const order = get<Order>(db, `${selectOrders(kind)} WHERE o.id = ?`, id);
  if (!order) throw new BizError(`找不到${cfg.label}`, 404);
  const items = all<OrderItem>(
    db,
    `SELECT i.id, i.product_id, p.sku, p.name AS product_name, p.unit, i.qty, i.unit_price, i.amount
     FROM ${cfg.items} i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? ORDER BY i.id`,
    id,
  );
  const payments = all<Payment>(
    db,
    "SELECT id, amount, method, paid_at, note, created_at FROM payments WHERE order_type = ? AND order_id = ? ORDER BY id",
    kind,
    id,
  );
  return { ...order, items, payments };
}

export function createOrder(db: DB, kind: OrderKind, input: OrderInput, userId: number): { id: number; orderNo: string } {
  const cfg = ORDER_CFG[kind];
  if (!input.partyId || !get(db, `SELECT 1 FROM ${cfg.partyTable} WHERE id = ?`, input.partyId)) {
    throw new BizError(`請選擇${cfg.partyLabel}`);
  }
  if (input.items.length === 0) throw new BizError("請至少輸入一項商品");
  for (const it of input.items) {
    const p = getProduct(db, it.productId);
    if (!p.active) throw new BizError(`商品「${p.name}」已停用`);
  }
  return tx(db, () => {
    const orderNo = nextOrderNo(db, kind, input.orderDate);
    const subtotal = input.items.reduce((s, it) => s + it.qty * it.unitPrice, 0);
    const tax = calcTax(subtotal);
    const id = insert(
      db,
      `INSERT INTO ${cfg.table} (order_no, ${cfg.partyCol}, order_date, subtotal, tax, total, note, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      orderNo,
      input.partyId,
      input.orderDate,
      subtotal,
      tax,
      subtotal + tax,
      input.note,
      userId,
    );
    for (const it of input.items) {
      insert(
        db,
        `INSERT INTO ${cfg.items} (order_id, product_id, qty, unit_price, amount) VALUES (?, ?, ?, ?, ?)`,
        id,
        it.productId,
        it.qty,
        it.unitPrice,
        it.qty * it.unitPrice,
      );
    }
    return { id, orderNo };
  });
}

function requireDraft(order: Order, label: string) {
  if (order.status !== "draft") throw new BizError(`只有草稿狀態的${label}可以執行此操作`);
}

export function receivePurchase(db: DB, id: number, userId: number) {
  tx(db, () => {
    const po = getOrder(db, "purchase", id);
    requireDraft(po, "採購單");
    for (const it of po.items) stockIn(db, it.product_id, it.qty, it.unit_price, "purchase", po.order_no, userId);
    run(db, "UPDATE purchase_orders SET status = 'received' WHERE id = ?", id);
    postJournal(db, {
      date: today(),
      description: `採購入庫 ${po.order_no}（${po.party_name}）`,
      refNo: po.order_no,
      lines: [
        { account: ACC.inventory, debit: po.subtotal },
        { account: ACC.inputTax, debit: po.tax },
        { account: ACC.payable, credit: po.total },
      ],
    });
  });
}

export function shipSales(db: DB, id: number, userId: number) {
  tx(db, () => {
    const so = getOrder(db, "sales", id);
    requireDraft(so, "銷貨單");
    let cost = 0;
    for (const it of so.items) {
      const out = stockOut(db, it.product_id, it.qty, "sale", so.order_no, userId);
      run(db, "UPDATE sales_order_items SET unit_cost = ? WHERE id = ?", out.unitCost, it.id);
      cost += out.value;
    }
    run(db, "UPDATE sales_orders SET status = 'shipped', cost_total = ? WHERE id = ?", cost, id);
    postJournal(db, {
      date: today(),
      description: `銷貨出庫 ${so.order_no}（${so.party_name}）`,
      refNo: so.order_no,
      lines: [
        { account: ACC.receivable, debit: so.total },
        { account: ACC.sales, credit: so.subtotal },
        { account: ACC.outputTax, credit: so.tax },
        { account: ACC.cogs, debit: cost },
        { account: ACC.inventory, credit: cost },
      ],
    });
  });
}

export function cancelOrder(db: DB, kind: OrderKind, id: number) {
  const cfg = ORDER_CFG[kind];
  const order = getOrder(db, kind, id);
  requireDraft(order, cfg.label);
  run(db, `UPDATE ${cfg.table} SET status = 'cancelled' WHERE id = ?`, id);
}

export function parsePayment(body: Body) {
  const method = (text(body.method) || "bank") as PaymentMethod;
  if (!["cash", "bank", "check"].includes(method)) throw new BizError("付款方式不正確");
  return {
    amount: intVal(body.amount, "金額", 1),
    method,
    paidAt: dateVal(body.paid_at || body.paidAt || today(), "收付款日期"),
    note: optStr(body.note, "備註", 200),
  };
}

export function recordPayment(
  db: DB,
  kind: OrderKind,
  orderId: number,
  input: { amount: number; method: PaymentMethod; paidAt: string; note: string | null },
  userId: number,
) {
  const cfg = ORDER_CFG[kind];
  tx(db, () => {
    const order = getOrder(db, kind, orderId);
    if (order.status !== cfg.doneStatus) {
      throw new BizError(kind === "sales" ? "銷貨單出貨後才能收款" : "採購單入庫後才能付款");
    }
    const outstanding = order.total - order.settled_amount;
    if (input.amount > outstanding) throw new BizError(`金額超過未結金額 ${outstanding}`);
    insert(
      db,
      "INSERT INTO payments (order_type, order_id, amount, method, paid_at, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
      kind,
      orderId,
      input.amount,
      input.method,
      input.paidAt,
      input.note,
      userId,
    );
    run(db, `UPDATE ${cfg.table} SET ${cfg.settledCol} = ${cfg.settledCol} + ? WHERE id = ?`, input.amount, orderId);
    const money = input.method === "cash" ? ACC.cash : ACC.bank;
    postJournal(db, {
      date: input.paidAt,
      description: `${kind === "sales" ? "收款" : "付款"} ${order.order_no}（${order.party_name}）`,
      refNo: order.order_no,
      lines:
        kind === "sales"
          ? [
              { account: money, debit: input.amount },
              { account: ACC.receivable, credit: input.amount },
            ]
          : [
              { account: ACC.payable, debit: input.amount },
              { account: money, credit: input.amount },
            ],
    });
  });
}
