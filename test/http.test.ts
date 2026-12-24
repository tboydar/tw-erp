import { describe, expect, test } from "bun:test";
import { getProduct } from "../src/services/master";
import { basicData, form, loginCookie, ORIGIN, setup } from "./helpers";

const FORM = "application/x-www-form-urlencoded";

describe("網頁介面", () => {
  test("未登入會導向登入頁，登入頁為正體中文", async () => {
    const { app } = await setup();
    const res = await app.request("/");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/login");

    const login = await app.request("/login");
    const html = await login.text();
    expect(html).toContain('lang="zh-Hant-TW"');
    expect(html).toContain("登入");
  });

  test("密碼錯誤顯示錯誤訊息", async () => {
    const { app } = await setup();
    const res = await app.request("/login", {
      method: "POST",
      headers: { ...ORIGIN, "content-type": FORM },
      body: form({ username: "admin", password: "wrong-password" }),
    });
    expect(res.status).toBe(401);
    expect(await res.text()).toContain("帳號或密碼錯誤");
  });

  test("登入後可瀏覽各模組頁面", async () => {
    const { app, db } = await setup();
    basicData(db);
    const cookie = await loginCookie(app, "admin", "admin1234");
    expect(cookie).toStartWith("erp_session=");
    const pages: [string, string][] = [
      ["/", "儀表板"],
      ["/customers", "客戶管理"],
      ["/suppliers", "供應商管理"],
      ["/products", "商品管理"],
      ["/inventory", "庫存異動"],
      ["/purchases", "採購管理"],
      ["/purchases/new", "新增採購單"],
      ["/sales", "銷售管理"],
      ["/sales/new", "新增銷貨單"],
      ["/accounting", "試算表"],
      ["/accounting/journal", "日記簿"],
      ["/accounting/journal/new", "新增傳票"],
      ["/reports", "報表中心"],
      ["/users", "使用者管理"],
    ];
    for (const [path, text] of pages) {
      const res = await app.request(path, { headers: { cookie } });
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toContain(text);
    }
  });

  test("透過表單建立銷貨單並出貨", async () => {
    const { app, db } = await setup();
    const { customerId, supplierId, productId } = basicData(db);
    const cookie = await loginCookie(app, "admin", "admin1234");
    const headers = { ...ORIGIN, cookie, "content-type": FORM };

    const po = await app.request("/purchases", {
      method: "POST",
      headers,
      body: form({
        party_id: String(supplierId),
        order_date: "2026-03-01",
        product_id: [String(productId), ""],
        qty: ["10", ""],
        unit_price: ["100", ""],
      }),
    });
    expect(po.status).toBe(302);
    const poPath = po.headers.get("location")!.split("?")[0]!;
    expect((await app.request(`${poPath}/receive`, { method: "POST", headers })).status).toBe(302);
    expect(getProduct(db, productId).stock_qty).toBe(10);

    const so = await app.request("/sales", {
      method: "POST",
      headers,
      body: form({ party_id: String(customerId), order_date: "2026-03-02", product_id: String(productId), qty: "3", unit_price: "200" }),
    });
    const soPath = so.headers.get("location")!.split("?")[0]!;
    await app.request(`${soPath}/ship`, { method: "POST", headers });
    expect(getProduct(db, productId).stock_qty).toBe(7);

    const detail = await (await app.request(soPath, { headers: { cookie } })).text();
    expect(detail).toContain("已出貨");
    expect(detail).toContain("630");
  });

  test("商品表單可切換啟用狀態", async () => {
    const { app, db } = await setup();
    const { productId } = basicData(db);
    const cookie = await loginCookie(app, "admin", "admin1234");
    const headers = { ...ORIGIN, cookie, "content-type": FORM };
    const fields = { sku: "P-1", name: "測試商品", sale_price: "200", safety_stock: "5" };

    await app.request(`/products/${productId}`, { method: "POST", headers, body: form({ ...fields, active: "0" }) });
    expect(getProduct(db, productId).active).toBe(0);
    await app.request(`/products/${productId}`, { method: "POST", headers, body: form({ ...fields, active: ["0", "1"] }) });
    expect(getProduct(db, productId).active).toBe(1);
  });

  test("表單錯誤以正體中文顯示", async () => {
    const { app } = await setup();
    const cookie = await loginCookie(app, "admin", "admin1234");
    const res = await app.request("/customers", {
      method: "POST",
      headers: { ...ORIGIN, cookie, "content-type": FORM },
      body: form({ code: "C9", name: "", tax_id: "" }),
    });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("請填寫名稱");
  });

  test("唯讀帳號不可新增資料，也不可進入使用者管理", async () => {
    const { app } = await setup();
    const cookie = await loginCookie(app, "viewer", "viewer1234");
    const res = await app.request("/customers", {
      method: "POST",
      headers: { ...ORIGIN, cookie, "content-type": FORM },
      body: form({ code: "C9", name: "甲" }),
    });
    expect(res.status).toBe(403);
    expect((await app.request("/users", { headers: { cookie } })).status).toBe(403);
  });

  test("跨站表單請求被 CSRF 防護擋下", async () => {
    const { app } = await setup();
    const cookie = await loginCookie(app, "admin", "admin1234");
    const res = await app.request("/customers", {
      method: "POST",
      headers: { Origin: "https://evil.example", cookie, "content-type": FORM },
      body: form({ code: "C9", name: "甲" }),
    });
    expect(res.status).toBe(403);
  });

  test("登出後 session 失效", async () => {
    const { app } = await setup();
    const cookie = await loginCookie(app, "admin", "admin1234");
    await app.request("/logout", { method: "POST", headers: { ...ORIGIN, cookie } });
    expect((await app.request("/", { headers: { cookie } })).status).toBe(302);
  });
});

describe("REST API", () => {
  async function token(app: Awaited<ReturnType<typeof setup>>["app"], username = "admin", password = "admin1234") {
    const res = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    return ((await res.json()) as { token: string }).token;
  }

  test("未帶 token 回傳 401", async () => {
    const { app } = await setup();
    const res = await app.request("/api/v1/products");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "未登入或登入已逾期" });
  });

  test("以 API 完成採購、銷售、收款", async () => {
    const { app, db } = await setup();
    const { customerId, supplierId, productId } = basicData(db);
    const auth = { authorization: `Bearer ${await token(app)}`, "content-type": "application/json" };
    const post = (path: string, body: unknown = {}) =>
      app.request(`/api/v1${path}`, { method: "POST", headers: auth, body: JSON.stringify(body) });

    const po = (await (await post("/purchase-orders", { partyId: supplierId, orderDate: "2026-04-01", items: [{ productId, qty: 20, unitPrice: 50 }] })).json()) as { id: number; total: number };
    expect(po.total).toBe(1050);
    expect((await post(`/purchase-orders/${po.id}/receive`)).status).toBe(200);

    const soRes = await post("/sales-orders", { partyId: customerId, orderDate: "2026-04-02", items: [{ productId, qty: 5, unitPrice: 200 }] });
    expect(soRes.status).toBe(201);
    const so = (await soRes.json()) as { id: number; total: number };
    const shipped = (await (await post(`/sales-orders/${so.id}/ship`)).json()) as { status: string };
    expect(shipped.status).toBe("shipped");

    const paid = (await (await post(`/sales-orders/${so.id}/payments`, { amount: so.total, method: "bank", paidAt: "2026-04-03" })).json()) as { settled_amount: number };
    expect(paid.settled_amount).toBe(1050);

    const tb = (await (await app.request("/api/v1/reports/trial-balance", { headers: auth })).json()) as { debit: number; credit: number }[];
    expect(tb.reduce((s, r) => s + r.debit, 0)).toBe(tb.reduce((s, r) => s + r.credit, 0));

    const bad = await post(`/sales-orders/${so.id}/ship`);
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toContain("草稿");
  });

  test("唯讀帳號 API 寫入回傳 403", async () => {
    const { app } = await setup();
    const res = await app.request("/api/v1/customers", {
      method: "POST",
      headers: { authorization: `Bearer ${await token(app, "viewer", "viewer1234")}`, "content-type": "application/json" },
      body: JSON.stringify({ code: "C9", name: "甲" }),
    });
    expect(res.status).toBe(403);
  });

  test("不存在的 API 回傳 JSON 404", async () => {
    const { app } = await setup();
    const res = await app.request("/api/v1/nope", { headers: { authorization: `Bearer ${await token(app)}` } });
    expect(res.status).toBe(404);
  });
});
