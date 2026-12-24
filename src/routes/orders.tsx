import { Hono } from "hono";
import type { DB } from "../db";
import { canWrite } from "../lib/auth";
import { num, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, today } from "../lib/format";
import { idVal } from "../lib/validate";
import { listParties, listProducts } from "../services/master";
import {
  cancelOrder,
  createOrder,
  getOrder,
  listOrders,
  ORDER_CFG,
  parseOrderForm,
  parsePayment,
  receivePurchase,
  recordPayment,
  shipSales,
  type OrderKind,
} from "../services/orders";
import type { AppEnv } from "../types";
import { Empty, Money, PageHeader, PostButton, StatusBadge } from "../views/components";
import { redirectOk, render } from "../views/render";

const ROWS = 6;

export function orderRoutes(db: DB, kind: OrderKind) {
  const r = new Hono<AppEnv>();
  const cfg = ORDER_CFG[kind];
  const base = kind === "sales" ? "/sales" : "/purchases";
  const settledLabel = kind === "sales" ? "已收款" : "已付款";
  const doneAction = kind === "sales" ? "出貨" : "入庫";

  r.get("/", (c) => {
    const status = c.req.query("status") ?? "";
    const q = c.req.query("q") ?? "";
    const rows = listOrders(db, kind, { status, q });
    return render(
      c,
      `${cfg.label}`,
      <>
        <PageHeader title={kind === "sales" ? "銷售管理" : "採購管理"}>
          {canWrite(c.get("user")) ? (
            <a class="btn btn-primary" href={`${base}/new`}>
              新增{cfg.label}
            </a>
          ) : null}
        </PageHeader>
        <form class="search" method="get">
          <input name="q" value={q} placeholder={`搜尋單號或${cfg.partyLabel}`} />
          <select name="status">
            <option value="">全部狀態</option>
            {["draft", cfg.doneStatus, "cancelled"].map((s) => (
              <option value={s} selected={s === status}>
                {ORDER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <button type="submit">搜尋</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>單號</th>
                <th>日期</th>
                <th>{cfg.partyLabel}</th>
                <th>狀態</th>
                <th class="num">未稅金額</th>
                <th class="num">稅額</th>
                <th class="num">含稅總額</th>
                <th class="num">{settledLabel}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <Empty cols={8} /> : null}
              {rows.map((o) => (
                <tr>
                  <td>
                    <a href={`${base}/${o.id}`}>{o.order_no}</a>
                  </td>
                  <td>{o.order_date}</td>
                  <td>{o.party_name}</td>
                  <td>
                    <StatusBadge status={o.status} />
                    {o.status === cfg.doneStatus && o.settled_amount >= o.total ? (
                      <span class="badge paid" style="margin-left:.3rem">
                        已結清
                      </span>
                    ) : null}
                  </td>
                  <td class="num">
                    <Money value={o.subtotal} />
                  </td>
                  <td class="num">
                    <Money value={o.tax} />
                  </td>
                  <td class="num">
                    <Money value={o.total} />
                  </td>
                  <td class="num">
                    <Money value={o.settled_amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>,
    );
  });

  r.get("/new", (c) => {
    const parties = listParties(db, cfg.partyTable);
    const products = listProducts(db, { activeOnly: true });
    return render(
      c,
      `新增${cfg.label}`,
      <>
        <PageHeader title={`新增${cfg.label}`} />
        <form method="post" action={base} class="panel order-form">
          <div class="form-grid">
            <label>
              {cfg.partyLabel}
              <select name="party_id" required>
                <option value="">請選擇</option>
                {parties.map((p) => (
                  <option value={p.id}>
                    {p.code} {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              單據日期
              <input name="order_date" type="date" value={today()} required />
            </label>
            <label class="full">
              備註
              <input name="note" />
            </label>
          </div>
          <h2 style="margin-top:1.25rem">明細</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>商品</th>
                  <th class="num" style="width:120px">
                    數量
                  </th>
                  <th class="num" style="width:150px">
                    單價（未稅）
                  </th>
                  <th class="num" style="width:140px">
                    金額
                  </th>
                </tr>
              </thead>
              <tbody id="items">
                {Array.from({ length: ROWS }, () => (
                  <tr class="item-row">
                    <td>
                      <select name="product_id">
                        <option value="">—</option>
                        {products.map((p) => (
                          <option
                            value={p.id}
                            data-price={kind === "sales" ? p.sale_price : Math.round(p.cost_price)}
                          >
                            {p.sku} {p.name}（庫存 {p.stock_qty}
                            {p.unit}）
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input name="qty" type="number" min={1} step="1" />
                    </td>
                    <td>
                      <input name="unit_price" type="number" min={0} step="1" />
                    </td>
                    <td class="num amount">0</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="form-actions">
            <button type="button" data-add-row="#items">
              ＋ 增加一列
            </button>
          </div>
          <table class="summary">
            <tbody>
              <tr>
                <td>未稅合計</td>
                <td class="num" id="subtotal">
                  0
                </td>
              </tr>
              <tr>
                <td>營業稅 5%</td>
                <td class="num" id="tax">
                  0
                </td>
              </tr>
              <tr class="total">
                <td>含稅總額</td>
                <td class="num" id="total">
                  0
                </td>
              </tr>
            </tbody>
          </table>
          <div class="form-actions">
            <button class="primary" type="submit">
              建立{cfg.label}
            </button>
            <a class="btn" href={base}>
              取消
            </a>
          </div>
        </form>
      </>,
    );
  });

  r.post("/", async (c) => {
    const input = parseOrderForm(await c.req.parseBody({ all: true }));
    const { id, orderNo } = createOrder(db, kind, input, c.get("user").id);
    return redirectOk(c, `${base}/${id}`, `已建立${cfg.label} ${orderNo}`);
  });

  r.get("/:id", (c) => {
    const o = getOrder(db, kind, idVal(c.req.param("id")));
    const writable = canWrite(c.get("user"));
    const outstanding = o.total - o.settled_amount;
    return render(
      c,
      `${cfg.label} ${o.order_no}`,
      <>
        <PageHeader title={`${cfg.label} ${o.order_no}`}>
          <StatusBadge status={o.status} />
          {writable && o.status === "draft" ? (
            <>
              <PostButton
                action={`${base}/${o.id}/${kind === "sales" ? "ship" : "receive"}`}
                label={`確認${doneAction}`}
                variant="primary"
                confirm={`確認${doneAction}後將異動庫存並產生會計傳票，確定嗎？`}
              />
              <PostButton
                action={`${base}/${o.id}/cancel`}
                label="作廢"
                variant="danger"
                confirm="確定作廢此單據？"
              />
            </>
          ) : null}
          <button type="button" data-print="1">
            列印
          </button>
          <a class="btn" href={base}>
            返回列表
          </a>
        </PageHeader>
        <div class="panel">
          <div class="form-grid">
            <div>
              <div class="muted">{cfg.partyLabel}</div>
              <div>{o.party_name}</div>
            </div>
            <div>
              <div class="muted">單據日期</div>
              <div>{o.order_date}</div>
            </div>
            <div>
              <div class="muted">建立時間</div>
              <div>{o.created_at}</div>
            </div>
            <div>
              <div class="muted">備註</div>
              <div>{o.note ?? "—"}</div>
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>料號</th>
                <th>品名</th>
                <th class="num">數量</th>
                <th class="num">單價</th>
                <th class="num">金額</th>
              </tr>
            </thead>
            <tbody>
              {o.items.map((it) => (
                <tr>
                  <td>{it.sku}</td>
                  <td>{it.product_name}</td>
                  <td class="num">
                    {num(it.qty)} {it.unit}
                  </td>
                  <td class="num">
                    <Money value={it.unit_price} />
                  </td>
                  <td class="num">
                    <Money value={it.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <table class="summary" style="margin-top:1rem">
          <tbody>
            <tr>
              <td>未稅合計</td>
              <td class="num">
                <Money value={o.subtotal} />
              </td>
            </tr>
            <tr>
              <td>營業稅 5%</td>
              <td class="num">
                <Money value={o.tax} />
              </td>
            </tr>
            <tr class="total">
              <td>含稅總額</td>
              <td class="num">
                <Money value={o.total} />
              </td>
            </tr>
            <tr>
              <td>{settledLabel}</td>
              <td class="num">
                <Money value={o.settled_amount} />
              </td>
            </tr>
            <tr>
              <td>未結金額</td>
              <td class={`num ${outstanding > 0 ? "text-danger" : ""}`}>
                <Money value={o.status === cfg.doneStatus ? outstanding : 0} />
              </td>
            </tr>
          </tbody>
        </table>

        <div class="panel" style="margin-top:1.25rem">
          <h2>{kind === "sales" ? "收款紀錄" : "付款紀錄"}</h2>
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>方式</th>
                <th class="num">金額</th>
                <th>備註</th>
              </tr>
            </thead>
            <tbody>
              {o.payments.length === 0 ? <Empty cols={4} /> : null}
              {o.payments.map((p) => (
                <tr>
                  <td>{p.paid_at}</td>
                  <td>{PAYMENT_METHOD_LABEL[p.method]}</td>
                  <td class="num">
                    <Money value={p.amount} />
                  </td>
                  <td>{p.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {writable && o.status === cfg.doneStatus && outstanding > 0 ? (
            <form method="post" action={`${base}/${o.id}/payments`} class="no-print" style="margin-top:1rem">
              <div class="form-grid">
                <label>
                  金額
                  <input name="amount" type="number" min={1} max={outstanding} value={outstanding} required />
                </label>
                <label>
                  方式
                  <select name="method">
                    {Object.entries(PAYMENT_METHOD_LABEL).map(([v, l]) => (
                      <option value={v} selected={v === "bank"}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  日期
                  <input name="paid_at" type="date" value={today()} required />
                </label>
                <label>
                  備註
                  <input name="note" />
                </label>
              </div>
              <div class="form-actions">
                <button class="primary" type="submit">
                  登錄{kind === "sales" ? "收款" : "付款"}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </>,
    );
  });

  r.post(`/:id/${kind === "sales" ? "ship" : "receive"}`, (c) => {
    const id = idVal(c.req.param("id"));
    if (kind === "sales") shipSales(db, id, c.get("user").id);
    else receivePurchase(db, id, c.get("user").id);
    return redirectOk(c, `${base}/${id}`, `已完成${doneAction}`);
  });

  r.post("/:id/cancel", (c) => {
    const id = idVal(c.req.param("id"));
    cancelOrder(db, kind, id);
    return redirectOk(c, `${base}/${id}`, "單據已作廢");
  });

  r.post("/:id/payments", async (c) => {
    const id = idVal(c.req.param("id"));
    recordPayment(db, kind, id, parsePayment(await c.req.parseBody()), c.get("user").id);
    return redirectOk(c, `${base}/${id}`, kind === "sales" ? "已登錄收款" : "已登錄付款");
  });

  return r;
}
