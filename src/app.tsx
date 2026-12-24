import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { getCookie } from "hono/cookie";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { DB } from "./db";
import { SESSION_COOKIE, userFromToken } from "./lib/auth";
import { BizError, translateDbError } from "./lib/errors";
import { accountingRoutes } from "./routes/accounting";
import { apiRoutes } from "./routes/api";
import { authRoutes } from "./routes/auth";
import { dashboardRoutes } from "./routes/dashboard";
import { inventoryRoutes } from "./routes/inventory";
import { orderRoutes } from "./routes/orders";
import { partyRoutes } from "./routes/parties";
import { productRoutes } from "./routes/products";
import { reportRoutes } from "./routes/reports";
import { userRoutes } from "./routes/users";
import type { AppEnv } from "./types";
import { CSS, JS } from "./views/assets";
import { PageHeader } from "./views/components";
import { render } from "./views/render";

const isApi = (path: string) => path.startsWith("/api/");

export function createApp(db: DB) {
  const app = new Hono<AppEnv>();

  app.use(secureHeaders());
  app.use(csrf());

  const asset = (body: string, type: string) => () =>
    new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=3600" } });
  app.get("/assets/app.css", asset(CSS, "text/css; charset=utf-8"));
  app.get("/assets/app.js", asset(JS, "text/javascript; charset=utf-8"));
  app.get("/healthz", (c) => c.json({ ok: true }));

  app.route("/api/v1", apiRoutes(db));
  app.route("/", authRoutes(db));

  app.use("*", async (c, next) => {
    if (isApi(c.req.path)) return next();
    const token = getCookie(c, SESSION_COOKIE);
    const user = token ? userFromToken(db, token) : null;
    if (!user) return c.redirect("/login");
    c.set("user", user);
    if (c.req.method !== "GET" && c.req.method !== "HEAD" && user.role === "viewer") {
      throw new BizError("唯讀帳號無法執行此操作", 403);
    }
    await next();
  });

  app.route("/", dashboardRoutes(db));
  app.route("/customers", partyRoutes(db, "customers"));
  app.route("/suppliers", partyRoutes(db, "suppliers"));
  app.route("/products", productRoutes(db));
  app.route("/inventory", inventoryRoutes(db));
  app.route("/purchases", orderRoutes(db, "purchase"));
  app.route("/sales", orderRoutes(db, "sales"));
  app.route("/accounting", accountingRoutes(db));
  app.route("/reports", reportRoutes(db));
  app.route("/users", userRoutes(db));

  app.notFound((c) => {
    if (isApi(c.req.path)) return c.json({ error: "找不到此 API" }, 404);
    c.status(404);
    return render(c, "找不到頁面", <ErrorView title="找不到頁面" message="您要找的頁面不存在。" />);
  });

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    const biz = err instanceof BizError ? err : translateDbError(err);
    if (!biz) console.error(err);
    const status = (biz?.status ?? 500) as ContentfulStatusCode;
    const message = biz?.message ?? "系統發生錯誤，請稍後再試";
    if (isApi(c.req.path)) return c.json({ error: message }, status);
    c.status(status);
    return render(c, "操作失敗", <ErrorView title="操作失敗" message={message} />);
  });

  return app;
}

function ErrorView(props: { title: string; message: string }) {
  return (
    <>
      <PageHeader title={props.title} />
      <div class="flash err">{props.message}</div>
      <a class="btn" href="javascript:history.back()">
        返回上一頁
      </a>{" "}
      <a class="btn" href="/">
        回到儀表板
      </a>
    </>
  );
}
