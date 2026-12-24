import { Hono } from "hono";
import type { DB } from "../db";
import { num, twd } from "../lib/format";
import { dashboard } from "../services/reports";
import type { Order } from "../services/orders";
import type { AppEnv } from "../types";
import { Empty, Money, PageHeader, StatusBadge } from "../views/components";
import { render } from "../views/render";

function Card(props: { label: string; value: string; sub?: string; href?: string }) {
  return (
    <div class="card">
      <div class="label">{props.label}</div>
      <div class="value">{props.href ? <a href={props.href}>{props.value}</a> : props.value}</div>
      {props.sub ? <div class="sub">{props.sub}</div> : null}
    </div>
  );
}

function RecentTable(props: { rows: Order[]; base: string; partyLabel: string }) {
  return (
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>單號</th>
            <th>{props.partyLabel}</th>
            <th>日期</th>
            <th>狀態</th>
            <th class="num">含稅總額</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.length === 0 ? <Empty cols={5} /> : null}
          {props.rows.map((o) => (
            <tr>
              <td>
                <a href={`${props.base}/${o.id}`}>{o.order_no}</a>
              </td>
              <td>{o.party_name}</td>
              <td>{o.order_date}</td>
              <td>
                <StatusBadge status={o.status} />
              </td>
              <td class="num">
                <Money value={o.total} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function dashboardRoutes(db: DB) {
  const r = new Hono<AppEnv>();
  r.get("/", (c) => {
    const d = dashboard(db);
    const max = Math.max(1, ...d.monthlySales.map((m) => m.total));
    return render(
      c,
      "儀表板",
      <>
        <PageHeader title="儀表板">
          <a class="btn btn-primary" href="/sales/new">
            新增銷貨單
          </a>
          <a class="btn" href="/purchases/new">
            新增採購單
          </a>
        </PageHeader>
        <div class="grid" style="margin-bottom:1.25rem">
          <Card label={`本月銷貨（${d.month}）`} value={twd(d.monthSales.total)} sub={`共 ${d.monthSales.count} 張已出貨單`} />
          <Card label="應收帳款" value={twd(d.receivable)} href="/reports" />
          <Card label="應付帳款" value={twd(d.payable)} href="/reports" />
          <Card label="現金及銀行存款" value={twd(d.cash)} href="/accounting" />
          <Card label="存貨價值" value={twd(d.inventoryValue)} sub={`${d.products} 項商品`} href="/inventory" />
          <Card
            label="累計損益"
            value={twd(d.profit.profit)}
            sub={`收入 ${num(d.profit.revenue)}／費用 ${num(d.profit.expense)}`}
          />
          <Card label="待出貨銷貨單" value={String(d.pendingSales)} href="/sales?status=draft" />
          <Card label="待入庫採購單" value={String(d.pendingPurchases)} href="/purchases?status=draft" />
        </div>

        <div class="grid-2">
          <div class="panel">
            <h2>近六個月銷貨（未稅）</h2>
            <table>
              <tbody>
                {d.monthlySales.length === 0 ? <Empty cols={3} /> : null}
                {d.monthlySales.map((m) => (
                  <tr>
                    <td style="width:90px">{m.month}</td>
                    <td>
                      <div class="bar" style={`width:${Math.round((m.total / max) * 100)}%`}></div>
                    </td>
                    <td class="num" style="width:130px">
                      <Money value={m.total} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="panel">
            <h2>低於安全庫存</h2>
            <table>
              <thead>
                <tr>
                  <th>料號</th>
                  <th>品名</th>
                  <th class="num">庫存</th>
                  <th class="num">安全庫存</th>
                </tr>
              </thead>
              <tbody>
                {d.lowStock.length === 0 ? <Empty cols={4} text="庫存皆充足" /> : null}
                {d.lowStock.map((p) => (
                  <tr class="warn">
                    <td>{p.sku}</td>
                    <td>
                      <a href={`/products/${p.id}/edit`}>{p.name}</a>
                    </td>
                    <td class="num">{num(p.stock_qty)}</td>
                    <td class="num">{num(p.safety_stock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="panel">
            <h2>最新銷貨單</h2>
            <RecentTable rows={d.recentSales} base="/sales" partyLabel="客戶" />
          </div>
          <div class="panel">
            <h2>最新採購單</h2>
            <RecentTable rows={d.recentPurchases} base="/purchases" partyLabel="供應商" />
          </div>
        </div>
      </>,
    );
  });
  return r;
}
