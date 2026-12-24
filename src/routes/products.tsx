import { Hono } from "hono";
import type { DB } from "../db";
import { canWrite } from "../lib/auth";
import { num } from "../lib/format";
import { idVal } from "../lib/validate";
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  parseProductInput,
  updateProduct,
  type Product,
} from "../services/master";
import type { AppEnv } from "../types";
import { Empty, Field, Money, PageHeader, PostButton } from "../views/components";
import { redirectOk, render } from "../views/render";

function ProductForm(props: { action: string; product?: Product }) {
  const p = props.product;
  const costEditable = !p || p.stock_qty === 0;
  return (
    <form method="post" action={props.action} class="panel">
      <div class="form-grid">
        <Field label="料號" name="sku" value={p?.sku} required placeholder="例：P-1001" />
        <Field label="品名" name="name" value={p?.name} required />
        <Field label="分類" name="category" value={p?.category} />
        <Field label="單位" name="unit" value={p?.unit ?? "個"} />
        <Field label="售價（未稅）" name="sale_price" type="number" min={0} value={p?.sale_price ?? 0} required />
        <Field label="安全庫存" name="safety_stock" type="number" min={0} value={p?.safety_stock ?? 0} />
        {costEditable ? (
          <Field
            label="參考成本"
            name="cost_price"
            type="number"
            min={0}
            value={Math.round(p?.cost_price ?? 0)}
            hint="有庫存後成本改由採購入庫以移動平均法自動計算"
          />
        ) : (
          <label>
            移動平均成本
            <input value={p ? p.cost_price.toFixed(2) : ""} disabled />
            <span class="hint">由採購入庫自動計算</span>
          </label>
        )}
        <label class="check">
          <input type="hidden" name="active" value="0" />
          <input type="checkbox" name="active" value="1" checked={!p || p.active === 1} />
          啟用
        </label>
      </div>
      <div class="form-actions">
        <button class="primary" type="submit">
          儲存
        </button>
        <a class="btn" href="/products">
          取消
        </a>
      </div>
    </form>
  );
}

export function productRoutes(db: DB) {
  const r = new Hono<AppEnv>();

  r.get("/", (c) => {
    const q = c.req.query("q") ?? "";
    const rows = listProducts(db, { q });
    const writable = canWrite(c.get("user"));
    return render(
      c,
      "商品管理",
      <>
        <PageHeader title="商品管理">
          {writable ? (
            <a class="btn btn-primary" href="/products/new">
              新增商品
            </a>
          ) : null}
        </PageHeader>
        <form class="search" method="get">
          <input name="q" value={q} placeholder="搜尋料號、品名或分類" />
          <button type="submit">搜尋</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>料號</th>
                <th>品名</th>
                <th>分類</th>
                <th>單位</th>
                <th class="num">售價</th>
                <th class="num">平均成本</th>
                <th class="num">庫存</th>
                <th class="num">安全庫存</th>
                <th>狀態</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <Empty cols={10} /> : null}
              {rows.map((p) => (
                <tr class={p.active && p.stock_qty <= p.safety_stock ? "warn" : ""}>
                  <td>{p.sku}</td>
                  <td>{p.name}</td>
                  <td>{p.category ?? ""}</td>
                  <td>{p.unit}</td>
                  <td class="num">
                    <Money value={p.sale_price} />
                  </td>
                  <td class="num">{p.cost_price.toFixed(2)}</td>
                  <td class="num">{num(p.stock_qty)}</td>
                  <td class="num">{num(p.safety_stock)}</td>
                  <td>{p.active ? "啟用" : <span class="muted">停用</span>}</td>
                  <td class="num">
                    <div class="actions" style="justify-content:flex-end">
                      <a class="btn btn-sm" href={`/inventory?product_id=${p.id}`}>
                        異動
                      </a>
                      {writable ? (
                        <>
                          <a class="btn btn-sm" href={`/products/${p.id}/edit`}>
                            編輯
                          </a>
                          <PostButton
                            action={`/products/${p.id}/delete`}
                            label="刪除"
                            variant="danger"
                            small
                            confirm={`確定刪除「${p.name}」？`}
                          />
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>,
    );
  });

  r.get("/new", (c) =>
    render(
      c,
      "新增商品",
      <>
        <PageHeader title="新增商品" />
        <ProductForm action="/products" />
      </>,
    ),
  );

  r.post("/", async (c) => {
    createProduct(db, parseProductInput(await c.req.parseBody({ all: true })));
    return redirectOk(c, "/products", "已新增商品");
  });

  r.get("/:id/edit", (c) => {
    const product = getProduct(db, idVal(c.req.param("id")));
    return render(
      c,
      "編輯商品",
      <>
        <PageHeader title={`編輯商品：${product.name}`} />
        <ProductForm action={`/products/${product.id}`} product={product} />
      </>,
    );
  });

  r.post("/:id", async (c) => {
    updateProduct(db, idVal(c.req.param("id")), parseProductInput(await c.req.parseBody({ all: true })));
    return redirectOk(c, "/products", "已更新商品");
  });

  r.post("/:id/delete", (c) => {
    deleteProduct(db, idVal(c.req.param("id")));
    return redirectOk(c, "/products", "已刪除商品");
  });

  return r;
}
