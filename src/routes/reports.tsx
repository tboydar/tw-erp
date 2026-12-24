import { Hono } from "hono";
import type { DB } from "../db";
import { num } from "../lib/format";
import { listProducts } from "../services/master";
import {
  agingBuckets,
  payables,
  receivables,
  topCustomers,
  topProducts,
  type OutstandingRow,
} from "../services/reports";
import type { AppEnv } from "../types";
import { Empty, Money, PageHeader } from "../views/components";
import { render } from "../views/render";

function OutstandingTable(props: { rows: OutstandingRow[]; base: string; partyLabel: string }) {
  const total = props.rows.reduce((s, r) => s + r.outstanding, 0);
  return (
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>單號</th>
            <th>{props.partyLabel}</th>
            <th>日期</th>
            <th class="num">天數</th>
            <th class="num">總額</th>
            <th class="num">已沖銷</th>
            <th class="num">未結</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.length === 0 ? <Empty cols={7} text="沒有未結款項" /> : null}
          {props.rows.map((r) => (
            <tr class={r.days > 60 ? "warn" : ""}>
              <td>
                <a href={`${props.base}/${r.id}`}>{r.order_no}</a>
              </td>
              <td>{r.party_name}</td>
              <td>{r.order_date}</td>
              <td class="num">{r.days}</td>
              <td class="num">
                <Money value={r.total} />
              </td>
              <td class="num">
                <Money value={r.settled} />
              </td>
              <td class="num">
                <Money value={r.outstanding} />
              </td>
            </tr>
          ))}
          <tr class="total">
            <td colspan={6}>合計</td>
            <td class="num">
              <Money value={total} />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function reportRoutes(db: DB) {
  const r = new Hono<AppEnv>();
  r.get("/", (c) => {
    const ar = receivables(db);
    const ap = payables(db);
    const aging = agingBuckets(ar);
    const products = listProducts(db).filter((p) => p.stock_qty > 0);
    const invTotal = products.reduce((s, p) => s + p.stock_qty * p.cost_price, 0);
    const customers = topCustomers(db);
    const best = topProducts(db);
    return render(
      c,
      "報表",
      <>
        <PageHeader title="報表中心">
          <button type="button" data-print="1">
            列印
          </button>
        </PageHeader>

        <div class="panel">
          <h2>應收帳款帳齡分析</h2>
          <div class="grid" style="margin-bottom:1rem">
            {Object.entries(aging).map(([k, v]) => (
              <div class="card">
                <div class="label">{k}</div>
                <div class="value">{num(v)}</div>
              </div>
            ))}
          </div>
          <OutstandingTable rows={ar} base="/sales" partyLabel="客戶" />
        </div>

        <div class="panel">
          <h2>應付帳款明細</h2>
          <OutstandingTable rows={ap} base="/purchases" partyLabel="供應商" />
        </div>

        <div class="grid-2">
          <div class="panel">
            <h2>客戶銷售排行（未稅）</h2>
            <table>
              <thead>
                <tr>
                  <th>客戶</th>
                  <th class="num">單數</th>
                  <th class="num">銷售額</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? <Empty cols={3} /> : null}
                {customers.map((x) => (
                  <tr>
                    <td>{x.name}</td>
                    <td class="num">{x.count}</td>
                    <td class="num">
                      <Money value={x.total} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="panel">
            <h2>商品毛利排行</h2>
            <table>
              <thead>
                <tr>
                  <th>商品</th>
                  <th class="num">數量</th>
                  <th class="num">營收</th>
                  <th class="num">毛利</th>
                  <th class="num">毛利率</th>
                </tr>
              </thead>
              <tbody>
                {best.length === 0 ? <Empty cols={5} /> : null}
                {best.map((x) => (
                  <tr>
                    <td>{x.name}</td>
                    <td class="num">{num(x.qty)}</td>
                    <td class="num">
                      <Money value={x.revenue} />
                    </td>
                    <td class="num">
                      <Money value={x.revenue - x.cost} />
                    </td>
                    <td class="num">{x.revenue ? (((x.revenue - x.cost) / x.revenue) * 100).toFixed(1) : "0.0"}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <h2>存貨評價表（移動平均成本）</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>料號</th>
                  <th>品名</th>
                  <th class="num">庫存</th>
                  <th class="num">平均成本</th>
                  <th class="num">存貨價值</th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? <Empty cols={5} /> : null}
                {products.map((p) => (
                  <tr>
                    <td>{p.sku}</td>
                    <td>{p.name}</td>
                    <td class="num">
                      {num(p.stock_qty)} {p.unit}
                    </td>
                    <td class="num">{p.cost_price.toFixed(2)}</td>
                    <td class="num">
                      <Money value={p.stock_qty * p.cost_price} />
                    </td>
                  </tr>
                ))}
                <tr class="total">
                  <td colspan={4}>合計</td>
                  <td class="num">
                    <Money value={invTotal} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </>,
    );
  });
  return r;
}
