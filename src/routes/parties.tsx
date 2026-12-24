import { Hono } from "hono";
import type { DB } from "../db";
import { canWrite } from "../lib/auth";
import { idVal } from "../lib/validate";
import {
  createParty,
  deleteParty,
  getParty,
  listParties,
  PARTY_LABEL,
  parsePartyInput,
  updateParty,
  type Party,
  type PartyKind,
} from "../services/master";
import type { AppEnv } from "../types";
import { Empty, Field, PageHeader, PostButton } from "../views/components";
import { redirectOk, render } from "../views/render";

function PartyForm(props: { action: string; party?: Party; label: string; back: string }) {
  const p = props.party;
  return (
    <form method="post" action={props.action} class="panel">
      <div class="form-grid">
        <Field label="代碼" name="code" value={p?.code} required placeholder="例：C001" />
        <Field label="名稱" name="name" value={p?.name} required />
        <Field label="統一編號" name="tax_id" value={p?.tax_id} hint="8 碼數字，可留空" />
        <Field label="聯絡人" name="contact" value={p?.contact} />
        <Field label="電話" name="phone" value={p?.phone} />
        <Field label="電子郵件" name="email" type="email" value={p?.email} />
        <Field label="地址" name="address" value={p?.address} full />
        <label class="full">
          備註
          <textarea name="note" rows={3}>
            {p?.note ?? ""}
          </textarea>
        </label>
      </div>
      <div class="form-actions">
        <button class="primary" type="submit">
          儲存
        </button>
        <a class="btn" href={props.back}>
          取消
        </a>
      </div>
    </form>
  );
}

export function partyRoutes(db: DB, kind: PartyKind) {
  const r = new Hono<AppEnv>();
  const label = PARTY_LABEL[kind];
  const base = `/${kind}`;

  r.get("/", (c) => {
    const q = c.req.query("q") ?? "";
    const rows = listParties(db, kind, q);
    const writable = canWrite(c.get("user"));
    return render(
      c,
      `${label}管理`,
      <>
        <PageHeader title={`${label}管理`}>
          {writable ? (
            <a class="btn btn-primary" href={`${base}/new`}>
              新增{label}
            </a>
          ) : null}
        </PageHeader>
        <form class="search" method="get">
          <input name="q" value={q} placeholder="搜尋代碼、名稱或統一編號" />
          <button type="submit">搜尋</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>代碼</th>
                <th>名稱</th>
                <th>統一編號</th>
                <th>聯絡人</th>
                <th>電話</th>
                <th>電子郵件</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <Empty cols={7} /> : null}
              {rows.map((p) => (
                <tr>
                  <td>{p.code}</td>
                  <td>{p.name}</td>
                  <td>{p.tax_id ?? ""}</td>
                  <td>{p.contact ?? ""}</td>
                  <td>{p.phone ?? ""}</td>
                  <td>{p.email ?? ""}</td>
                  <td class="num">
                    {writable ? (
                      <div class="actions" style="justify-content:flex-end">
                        <a class="btn btn-sm" href={`${base}/${p.id}/edit`}>
                          編輯
                        </a>
                        <PostButton
                          action={`${base}/${p.id}/delete`}
                          label="刪除"
                          variant="danger"
                          small
                          confirm={`確定刪除「${p.name}」？`}
                        />
                      </div>
                    ) : null}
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
      `新增${label}`,
      <>
        <PageHeader title={`新增${label}`} />
        <PartyForm action={base} label={label} back={base} />
      </>,
    ),
  );

  r.post("/", async (c) => {
    createParty(db, kind, parsePartyInput(await c.req.parseBody()));
    return redirectOk(c, base, `已新增${label}`);
  });

  r.get("/:id/edit", (c) => {
    const party = getParty(db, kind, idVal(c.req.param("id")));
    return render(
      c,
      `編輯${label}`,
      <>
        <PageHeader title={`編輯${label}：${party.name}`} />
        <PartyForm action={`${base}/${party.id}`} party={party} label={label} back={base} />
      </>,
    );
  });

  r.post("/:id", async (c) => {
    updateParty(db, kind, idVal(c.req.param("id")), parsePartyInput(await c.req.parseBody()));
    return redirectOk(c, base, `已更新${label}`);
  });

  r.post("/:id/delete", (c) => {
    deleteParty(db, kind, idVal(c.req.param("id")));
    return redirectOk(c, base, `已刪除${label}`);
  });

  return r;
}
