import { Hono } from "hono";
import type { DB } from "../db";
import { canWrite } from "../lib/auth";
import { MOVEMENT_LABEL, num, twd } from "../lib/format";
import { idVal, intVal, reqStr } from "../lib/validate";
import { adjustStock, inventoryValue, listMovements } from "../services/inventory";
import { listProducts } from "../services/master";
import type { AppEnv } from "../types";
import { Empty, PageHeader } from "../views/components";
import { redirectOk, render } from "../views/render";

export function inventoryRoutes(db: DB) {
  const r = new Hono<AppEnv>();

  r.get("/", (c) => {
    const pid = c.req.query("product_id");
    const productId = pid ? idVal(pid) : undefined;
    const products = listProducts(db);
    const rows = listMovements(db, { productId });
    return render(
      c,
      "庫存異動",
      <>
        <PageHeader title="庫存異動">
          <span class="muted">目前存貨價值：{twd(inventoryValue(db))}</span>
        </PageHeader>
        {canWrite(c.get("user")) ? (
          <form method="post" action="/inventory/adjust" class="panel">
            <h2>庫存調整（盤點）</h2>
            <div class="form-grid">
              <label>
                商品
                <select name="product_id" required>
                  <option value="">請選擇</option>
                  {products.map((p) => (
                    <option value={p.id} selected={p.id === productId}>
                      {p.sku} {p.name}（庫存 {p.stock_qty}）
                    </option>
                  ))}
                </select>
              </label>
              <label>
                調整數量
                <input name="qty" type="number" step="1" required placeholder="正數為盤盈、負數為盤損" />
              </label>
              <label>
                調整原因
                <input name="note" required placeholder="例：年度盤點、瑕疵報廢" />
              </label>
            </div>
            <div class="form-actions">
              <button class="primary" type="submit">
                送出調整
              </button>
            </div>
          </form>
        ) : null}
        <form class="search" method="get">
          <select name="product_id">
            <option value="">全部商品</option>
            {products.map((p) => (
              <option value={p.id} selected={p.id === productId}>
                {p.sku} {p.name}
              </option>
            ))}
          </select>
          <button type="submit">篩選</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>時間</th>
                <th>商品</th>
                <th>類型</th>
                <th class="num">數量</th>
                <th class="num">單位成本</th>
                <th>單號</th>
                <th>備註</th>
                <th>經手人</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <Empty cols={8} /> : null}
              {rows.map((m) => (
                <tr>
                  <td>{m.created_at}</td>
                  <td>
                    {m.sku} {m.product_name}
                  </td>
                  <td>{MOVEMENT_LABEL[m.type]}</td>
                  <td class={`num ${m.qty < 0 ? "text-danger" : "text-ok"}`}>
                    {m.qty > 0 ? "+" : ""}
                    {num(m.qty)} {m.unit}
                  </td>
                  <td class="num">{m.unit_cost.toFixed(2)}</td>
                  <td>{m.ref_no ?? ""}</td>
                  <td>{m.note ?? ""}</td>
                  <td>{m.user_name ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>,
    );
  });

  r.post("/adjust", async (c) => {
    const body = await c.req.parseBody();
    const productId = idVal(body.product_id);
    adjustStock(
      db,
      { productId, qty: intVal(body.qty, "調整數量", -1_000_000, 1_000_000), note: reqStr(body.note, "調整原因", 200) },
      c.get("user").id,
    );
    return redirectOk(c, `/inventory?product_id=${productId}`, "庫存已調整");
  });

  return r;
}
