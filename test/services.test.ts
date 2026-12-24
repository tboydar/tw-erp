import { describe, expect, test } from "bun:test";
import { openDb } from "../src/db";
import { seedDemo } from "../src/db/seed";
import { BizError } from "../src/lib/errors";
import { calcTax } from "../src/lib/format";
import { accountBalance, ACC, postJournal, trialBalance } from "../src/services/accounting";
import { adjustStock } from "../src/services/inventory";
import { getProduct, parsePartyInput } from "../src/services/master";
import { cancelOrder, createOrder, getOrder, receivePurchase, recordPayment, shipSales } from "../src/services/orders";
import { basicData, setup } from "./helpers";

function balanced(db: ReturnType<typeof openDb>) {
  const tb = trialBalance(db);
  return tb.reduce((s, r) => s + r.debit, 0) === tb.reduce((s, r) => s + r.credit, 0);
}

describe("會計", () => {
  test("借貸不平衡的傳票會被拒絕", async () => {
    const { db } = await setup();
    expect(() =>
      postJournal(db, {
        date: "2026-01-01",
        description: "錯誤傳票",
        lines: [
          { account: ACC.cash, debit: 100 },
          { account: ACC.capital, credit: 90 },
        ],
      }),
    ).toThrow(BizError);
  });

  test("不存在的科目會被拒絕且不留下半筆傳票", async () => {
    const { db } = await setup();
    expect(() =>
      postJournal(db, {
        date: "2026-01-01",
        description: "錯誤科目",
        lines: [
          { account: ACC.cash, debit: 100 },
          { account: "9999", credit: 100 },
        ],
      }),
    ).toThrow("會計科目不存在");
    expect(db.query("SELECT COUNT(*) AS n FROM journal_entries").get()).toEqual({ n: 0 });
  });

  test("營業稅 5% 四捨五入", () => {
    expect(calcTax(1000)).toBe(50);
    expect(calcTax(1010)).toBe(51);
    expect(calcTax(1009)).toBe(50);
  });
});

describe("採購流程", () => {
  test("入庫後增加庫存、以移動平均計算成本並產生應付帳款", async () => {
    const { db, adminId } = await setup();
    const { supplierId, productId } = basicData(db);

    const a = createOrder(db, "purchase", { partyId: supplierId, orderDate: "2026-01-01", note: null, items: [{ productId, qty: 10, unitPrice: 100 }] }, adminId);
    expect(a.orderNo).toBe("PO20260101-001");
    expect(getProduct(db, productId).stock_qty).toBe(0);
    receivePurchase(db, a.id, adminId);

    const b = createOrder(db, "purchase", { partyId: supplierId, orderDate: "2026-01-01", note: null, items: [{ productId, qty: 10, unitPrice: 130 }] }, adminId);
    expect(b.orderNo).toBe("PO20260101-002");
    receivePurchase(db, b.id, adminId);

    const p = getProduct(db, productId);
    expect(p.stock_qty).toBe(20);
    expect(p.cost_price).toBe(115);
    expect(accountBalance(db, ACC.inventory)).toBe(2300);
    expect(accountBalance(db, ACC.inputTax)).toBe(115);
    expect(accountBalance(db, ACC.payable)).toBe(2415);
    expect(balanced(db)).toBe(true);

    expect(() => receivePurchase(db, a.id, adminId)).toThrow("只有草稿狀態");
  });

  test("付款不可超過未結金額，付款後沖銷應付帳款", async () => {
    const { db, adminId } = await setup();
    const { supplierId, productId } = basicData(db);
    const { id } = createOrder(db, "purchase", { partyId: supplierId, orderDate: "2026-01-01", note: null, items: [{ productId, qty: 10, unitPrice: 100 }] }, adminId);

    const pay = { amount: 500, method: "bank" as const, paidAt: "2026-01-05", note: null };
    expect(() => recordPayment(db, "purchase", id, pay, adminId)).toThrow("入庫後才能付款");
    receivePurchase(db, id, adminId);
    expect(() => recordPayment(db, "purchase", id, { ...pay, amount: 2000 }, adminId)).toThrow("超過未結金額");
    recordPayment(db, "purchase", id, pay, adminId);

    expect(getOrder(db, "purchase", id).settled_amount).toBe(500);
    expect(accountBalance(db, ACC.payable)).toBe(550);
    expect(accountBalance(db, ACC.bank)).toBe(-500);
    expect(balanced(db)).toBe(true);
  });
});

describe("銷售流程", () => {
  test("庫存不足無法出貨，且不會改變任何資料", async () => {
    const { db, adminId } = await setup();
    const { customerId, productId } = basicData(db);
    const { id } = createOrder(db, "sales", { partyId: customerId, orderDate: "2026-02-01", note: null, items: [{ productId, qty: 3, unitPrice: 200 }] }, adminId);
    expect(() => shipSales(db, id, adminId)).toThrow("庫存不足");
    expect(getOrder(db, "sales", id).status).toBe("draft");
    expect(db.query("SELECT COUNT(*) AS n FROM journal_entries").get()).toEqual({ n: 0 });
  });

  test("出貨扣庫存、認列收入與銷貨成本，收款沖銷應收", async () => {
    const { db, adminId } = await setup();
    const { customerId, supplierId, productId } = basicData(db);
    const po = createOrder(db, "purchase", { partyId: supplierId, orderDate: "2026-01-01", note: null, items: [{ productId, qty: 10, unitPrice: 120 }] }, adminId);
    receivePurchase(db, po.id, adminId);

    const so = createOrder(db, "sales", { partyId: customerId, orderDate: "2026-02-01", note: null, items: [{ productId, qty: 4, unitPrice: 200 }] }, adminId);
    expect(so.orderNo).toBe("SO20260201-001");
    shipSales(db, so.id, adminId);

    expect(getProduct(db, productId).stock_qty).toBe(6);
    expect(accountBalance(db, "4111")).toBe(800);
    expect(accountBalance(db, ACC.outputTax)).toBe(40);
    expect(accountBalance(db, ACC.cogs)).toBe(480);
    expect(accountBalance(db, ACC.receivable)).toBe(840);
    expect(accountBalance(db, ACC.inventory)).toBe(720);

    recordPayment(db, "sales", so.id, { amount: 840, method: "cash", paidAt: "2026-02-10", note: null }, adminId);
    expect(accountBalance(db, ACC.receivable)).toBe(0);
    expect(accountBalance(db, ACC.cash)).toBe(840);
    expect(() =>
      recordPayment(db, "sales", so.id, { amount: 1, method: "cash", paidAt: "2026-02-10", note: null }, adminId),
    ).toThrow("超過未結金額");
    expect(balanced(db)).toBe(true);
  });

  test("只有草稿可以作廢，作廢後不可出貨", async () => {
    const { db, adminId } = await setup();
    const { customerId, productId } = basicData(db);
    const { id } = createOrder(db, "sales", { partyId: customerId, orderDate: "2026-02-01", note: null, items: [{ productId, qty: 1, unitPrice: 200 }] }, adminId);
    cancelOrder(db, "sales", id);
    expect(getOrder(db, "sales", id).status).toBe("cancelled");
    expect(() => shipSales(db, id, adminId)).toThrow("只有草稿狀態");
    expect(() => cancelOrder(db, "sales", id)).toThrow("只有草稿狀態");
  });

  test("建立單據必須有對象與明細", async () => {
    const { db, adminId } = await setup();
    const { customerId } = basicData(db);
    expect(() => createOrder(db, "sales", { partyId: 0, orderDate: "2026-02-01", note: null, items: [] }, adminId)).toThrow("請選擇客戶");
    expect(() => createOrder(db, "sales", { partyId: customerId, orderDate: "2026-02-01", note: null, items: [] }, adminId)).toThrow("至少輸入一項商品");
  });
});

describe("庫存調整", () => {
  test("盤損扣庫存並認列損失，不可調成負庫存", async () => {
    const { db, adminId } = await setup();
    const { supplierId, productId } = basicData(db);
    const po = createOrder(db, "purchase", { partyId: supplierId, orderDate: "2026-01-01", note: null, items: [{ productId, qty: 5, unitPrice: 100 }] }, adminId);
    receivePurchase(db, po.id, adminId);

    adjustStock(db, { productId, qty: -2, note: "盤點短少" }, adminId);
    expect(getProduct(db, productId).stock_qty).toBe(3);
    expect(accountBalance(db, "5122")).toBe(200);
    expect(() => adjustStock(db, { productId, qty: -10, note: "錯誤" }, adminId)).toThrow("庫存不足");
    expect(() => adjustStock(db, { productId, qty: 1, note: "" }, adminId)).toThrow("調整原因");
    expect(balanced(db)).toBe(true);
  });
});

describe("主檔驗證", () => {
  test("統一編號必須為 8 碼數字", () => {
    expect(() => parsePartyInput({ code: "C1", name: "甲", tax_id: "123" })).toThrow("統一編號");
    expect(parsePartyInput({ code: "C1", name: "甲", tax_id: "12345678" }).tax_id).toBe("12345678");
  });

  test("代碼重複由資料庫擋下", async () => {
    const { db } = await setup();
    basicData(db);
    expect(() => basicData(db)).toThrow("UNIQUE");
  });
});

describe("示範資料", () => {
  test("匯入後試算表借貸平衡且庫存不為負", async () => {
    const db = openDb(":memory:");
    await seedDemo(db);
    expect(balanced(db)).toBe(true);
    expect(db.query("SELECT COUNT(*) AS n FROM products WHERE stock_qty < 0").get()).toEqual({ n: 0 });
    expect((db.query("SELECT COUNT(*) AS n FROM sales_orders").get() as { n: number }).n).toBeGreaterThan(5);
  });
});
