import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { DB } from "../db";
import { login, SESSION_COOKIE, userFromToken } from "../lib/auth";
import { BizError } from "../lib/errors";
import { dateVal, idVal, intVal, reqStr, text, type Body } from "../lib/validate";
import { listAccounts, listJournal, postJournal, trialBalance } from "../services/accounting";
import { adjustStock, listMovements } from "../services/inventory";
import {
  createParty,
  createProduct,
  getParty,
  getProduct,
  listParties,
  listProducts,
  parsePartyInput,
  parseProductInput,
  type PartyKind,
} from "../services/master";
import {
  cancelOrder,
  createOrder,
  getOrder,
  listOrders,
  parseOrderJson,
  parsePayment,
  receivePurchase,
  recordPayment,
  shipSales,
  type OrderKind,
} from "../services/orders";
import { dashboard, payables, receivables } from "../services/reports";
import type { AppEnv } from "../types";

async function jsonBody(req: Request): Promise<Body> {
  try {
    const body = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Body;
  } catch {}
  throw new BizError("請求內容必須是 JSON 物件");
}

export function apiRoutes(db: DB) {
  const api = new Hono<AppEnv>();

  api.post("/auth/login", async (c) => {
    const body = await jsonBody(c.req.raw);
    const token = await login(db, text(body.username), text(body.password));
    if (!token) return c.json({ error: "帳號或密碼錯誤" }, 401);
    return c.json({ token });
  });

  api.use("*", async (c, next) => {
    const header = c.req.header("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : getCookie(c, SESSION_COOKIE);
    const user = token ? userFromToken(db, token) : null;
    if (!user) return c.json({ error: "未登入或登入已逾期" }, 401);
    if (c.req.method !== "GET" && user.role === "viewer") throw new BizError("唯讀帳號無法執行此操作", 403);
    c.set("user", user);
    await next();
  });

  api.get("/me", (c) => c.json(c.get("user")));
  api.get("/dashboard", (c) => c.json(dashboard(db)));

  for (const kind of ["customers", "suppliers"] as PartyKind[]) {
    api.get(`/${kind}`, (c) => c.json(listParties(db, kind, c.req.query("q") ?? "")));
    api.get(`/${kind}/:id`, (c) => c.json(getParty(db, kind, idVal(c.req.param("id")))));
    api.post(`/${kind}`, async (c) => {
      const id = createParty(db, kind, parsePartyInput(await jsonBody(c.req.raw)));
      return c.json(getParty(db, kind, id), 201);
    });
  }

  api.get("/products", (c) => c.json(listProducts(db, { q: c.req.query("q") ?? "" })));
  api.get("/products/:id", (c) => c.json(getProduct(db, idVal(c.req.param("id")))));
  api.post("/products", async (c) => {
    const id = createProduct(db, parseProductInput(await jsonBody(c.req.raw)));
    return c.json(getProduct(db, id), 201);
  });

  api.get("/inventory/movements", (c) => {
    const pid = c.req.query("productId");
    return c.json(listMovements(db, { productId: pid ? idVal(pid) : undefined }));
  });
  api.post("/inventory/adjust", async (c) => {
    const body = await jsonBody(c.req.raw);
    const productId = idVal(body.productId);
    adjustStock(
      db,
      { productId, qty: intVal(body.qty, "調整數量", -1_000_000, 1_000_000), note: reqStr(body.note, "調整原因", 200) },
      c.get("user").id,
    );
    return c.json(getProduct(db, productId));
  });

  const orderPaths: [string, OrderKind][] = [
    ["purchase-orders", "purchase"],
    ["sales-orders", "sales"],
  ];
  for (const [path, kind] of orderPaths) {
    api.get(`/${path}`, (c) =>
      c.json(listOrders(db, kind, { status: c.req.query("status") ?? "", q: c.req.query("q") ?? "" })),
    );
    api.get(`/${path}/:id`, (c) => c.json(getOrder(db, kind, idVal(c.req.param("id")))));
    api.post(`/${path}`, async (c) => {
      const { id } = createOrder(db, kind, parseOrderJson(await jsonBody(c.req.raw)), c.get("user").id);
      return c.json(getOrder(db, kind, id), 201);
    });
    api.post(`/${path}/:id/${kind === "sales" ? "ship" : "receive"}`, (c) => {
      const id = idVal(c.req.param("id"));
      if (kind === "sales") shipSales(db, id, c.get("user").id);
      else receivePurchase(db, id, c.get("user").id);
      return c.json(getOrder(db, kind, id));
    });
    api.post(`/${path}/:id/cancel`, (c) => {
      const id = idVal(c.req.param("id"));
      cancelOrder(db, kind, id);
      return c.json(getOrder(db, kind, id));
    });
    api.post(`/${path}/:id/payments`, async (c) => {
      const id = idVal(c.req.param("id"));
      recordPayment(db, kind, id, parsePayment(await jsonBody(c.req.raw)), c.get("user").id);
      return c.json(getOrder(db, kind, id), 201);
    });
  }

  api.get("/accounts", (c) => c.json(listAccounts(db)));
  api.get("/journal", (c) => c.json(listJournal(db, 200)));
  api.post("/journal", async (c) => {
    const body = await jsonBody(c.req.raw);
    const lines = Array.isArray(body.lines) ? (body.lines as Body[]) : [];
    const id = postJournal(db, {
      date: dateVal(body.date, "傳票日期"),
      description: text(body.description),
      refNo: text(body.refNo) || null,
      lines: lines.map((l) => ({ account: text(l.account), debit: Number(l.debit ?? 0), credit: Number(l.credit ?? 0) })),
    });
    return c.json({ id }, 201);
  });
  api.get("/reports/trial-balance", (c) => c.json(trialBalance(db)));
  api.get("/reports/receivables", (c) => c.json(receivables(db)));
  api.get("/reports/payables", (c) => c.json(payables(db)));

  return api;
}
