import { createUser, userCount } from "../lib/auth";
import { today } from "../lib/format";
import { ACC, postJournal } from "../services/accounting";
import { adjustStock } from "../services/inventory";
import { createParty, createProduct } from "../services/master";
import { createOrder, receivePurchase, recordPayment, shipSales } from "../services/orders";
import { get, type DB } from "./index";

export async function ensureAdmin(db: DB) {
  if (userCount(db) > 0) return;
  const configured = process.env.ADMIN_PASSWORD;
  if (process.env.NODE_ENV === "production" && !configured) {
    throw new Error("正式環境首次啟動必須設定 ADMIN_PASSWORD，拒絕使用預設密碼建立 admin 帳號。");
  }
  const password = configured || "admin1234";
  await createUser(db, { username: "admin", password, name: "系統管理員", role: "admin" });
  console.log(
    configured
      ? "已建立管理員帳號 admin（密碼依 ADMIN_PASSWORD 設定），請登入後立即修改。"
      : `已建立預設管理員帳號 admin（密碼：${password}，僅供開發），請登入後立即修改。`,
  );
}

function daysAgo(n: number): string {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export async function seedDemo(db: DB) {
  if (get(db, "SELECT 1 FROM products LIMIT 1")) {
    console.log("資料庫已有資料，略過示範資料匯入。");
    return;
  }
  await ensureAdmin(db);
  if (!get(db, "SELECT 1 FROM users WHERE username = 'staff'")) {
    await createUser(db, { username: "staff", password: "staff1234", name: "王小明", role: "staff" });
    await createUser(db, { username: "viewer", password: "viewer1234", name: "陳會計", role: "viewer" });
  }
  const adminId = get<{ id: number }>(db, "SELECT id FROM users WHERE username = 'admin'")!.id;

  const customers = [
    ["C001", "大同資訊股份有限公司", "12345675", "林經理", "02-2345-6789", "台北市中山區南京東路二段 100 號"],
    ["C002", "高雄港灣貿易有限公司", "23456789", "黃小姐", "07-331-2345", "高雄市苓雅區四維三路 8 號"],
    ["C003", "台中精密機械股份有限公司", "34567890", "張協理", "04-2255-6677", "台中市西屯區工業區一路 25 號"],
    ["C004", "新竹科技顧問社", "45678901", "吳先生", "03-578-1234", "新竹市東區光復路二段 101 號"],
    ["C005", "花蓮好山好水民宿", null, "李老闆", "03-823-4567", "花蓮縣花蓮市中正路 300 號"],
  ] as const;
  const suppliers = [
    ["S001", "宏達電子零件股份有限公司", "56789012", "周業務", "02-8797-1234", "新北市新店區民權路 88 號"],
    ["S002", "永豐文具批發行", "67890123", "鄭小姐", "02-2555-7788", "台北市大同區迪化街一段 50 號"],
    ["S003", "南部紙業股份有限公司", "78901234", "許課長", "06-2233-445", "台南市安南區工業五路 12 號"],
  ] as const;

  const cIds = customers.map(([code, name, tax_id, contact, phone, address]) =>
    createParty(db, "customers", { code, name, tax_id, contact, phone, email: null, address, note: null }),
  );
  const sIds = suppliers.map(([code, name, tax_id, contact, phone, address]) =>
    createParty(db, "suppliers", { code, name, tax_id, contact, phone, email: null, address, note: null }),
  );

  const products = [
    ["P-1001", "無線滑鼠", "3C 周邊", "個", 290, 20],
    ["P-1002", "機械式鍵盤", "3C 周邊", "個", 1690, 10],
    ["P-1003", "27 吋螢幕", "3C 周邊", "台", 6990, 10],
    ["P-1004", "USB-C 集線器", "3C 周邊", "個", 890, 15],
    ["P-2001", "A4 影印紙（500 張）", "辦公用品", "包", 135, 50],
    ["P-2002", "中性筆（12 入）", "辦公用品", "盒", 180, 30],
    ["P-2003", "資料夾（10 入）", "辦公用品", "組", 120, 20],
    ["P-3001", "人體工學椅", "辦公家具", "張", 8900, 3],
  ] as const;
  const pIds = products.map(([sku, name, category, unit, sale_price, safety_stock]) =>
    createProduct(db, { sku, name, category, unit, sale_price, safety_stock, cost_price: 0, active: 1 }),
  );

  postJournal(db, {
    date: daysAgo(120),
    description: "股東出資（期初資本）",
    lines: [
      { account: ACC.bank, debit: 2_000_000 },
      { account: ACC.capital, credit: 2_000_000 },
    ],
  });

  const purchases: [number, number, [number, number, number][]][] = [
    [sIds[0]!, 100, [[0, 200, 150], [1, 60, 1100], [2, 20, 5200], [3, 50, 520]]],
    [sIds[1]!, 95, [[5, 200, 95], [6, 120, 60]]],
    [sIds[2]!, 90, [[4, 500, 88]]],
    [sIds[0]!, 40, [[0, 100, 160], [7, 10, 6200]]],
  ];
  for (const [supplier, ago, lines] of purchases) {
    const { id } = createOrder(
      db,
      "purchase",
      {
        partyId: supplier,
        orderDate: daysAgo(ago),
        note: null,
        items: lines.map(([p, qty, unitPrice]) => ({ productId: pIds[p]!, qty, unitPrice })),
      },
      adminId,
    );
    receivePurchase(db, id, adminId);
    if (ago > 60) {
      const total = get<{ total: number }>(db, "SELECT total FROM purchase_orders WHERE id = ?", id)!.total;
      recordPayment(db, "purchase", id, { amount: total, method: "bank", paidAt: daysAgo(ago - 30), note: "月結匯款" }, adminId);
    }
  }

  const sales: [number, number, [number, number, number][], number][] = [
    [cIds[0]!, 85, [[0, 50, 290], [1, 20, 1690], [2, 5, 6990]], 1],
    [cIds[1]!, 70, [[4, 120, 130], [5, 40, 175]], 1],
    [cIds[2]!, 45, [[2, 6, 6800], [3, 20, 890]], 0.5],
    [cIds[3]!, 20, [[0, 30, 290], [1, 10, 1650], [7, 2, 8900]], 0],
    [cIds[4]!, 10, [[4, 30, 135], [6, 20, 120]], 0],
    [cIds[0]!, 3, [[3, 10, 890], [2, 3, 6990]], 0],
  ];
  for (const [customer, ago, lines, paidRatio] of sales) {
    const { id } = createOrder(
      db,
      "sales",
      {
        partyId: customer,
        orderDate: daysAgo(ago),
        note: null,
        items: lines.map(([p, qty, unitPrice]) => ({ productId: pIds[p]!, qty, unitPrice })),
      },
      adminId,
    );
    shipSales(db, id, adminId);
    if (paidRatio > 0) {
      const total = get<{ total: number }>(db, "SELECT total FROM sales_orders WHERE id = ?", id)!.total;
      recordPayment(
        db,
        "sales",
        id,
        { amount: Math.round(total * paidRatio), method: "bank", paidAt: daysAgo(Math.max(ago - 25, 0)), note: null },
        adminId,
      );
    }
  }

  createOrder(
    db,
    "sales",
    { partyId: cIds[2]!, orderDate: today(), note: "客戶急件，請優先出貨", items: [{ productId: pIds[1]!, qty: 5, unitPrice: 1690 }] },
    adminId,
  );
  createOrder(
    db,
    "purchase",
    { partyId: sIds[1]!, orderDate: today(), note: null, items: [{ productId: pIds[4]!, qty: 300, unitPrice: 90 }] },
    adminId,
  );

  adjustStock(db, { productId: pIds[6]!, qty: -2, note: "年度盤點短少" }, adminId);

  postJournal(db, {
    date: daysAgo(30),
    description: "支付辦公室租金",
    lines: [
      { account: "6112", debit: 45_000 },
      { account: ACC.bank, credit: 45_000 },
    ],
  });
  postJournal(db, {
    date: daysAgo(5),
    description: "支付員工薪資",
    lines: [
      { account: "6111", debit: 120_000 },
      { account: ACC.bank, credit: 120_000 },
    ],
  });

  console.log("示範資料匯入完成：帳號 admin / staff / viewer（密碼分別為 admin1234、staff1234、viewer1234）。");
}
