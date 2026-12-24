import { Hono } from "hono";
import type { DB } from "../db";
import { canWrite } from "../lib/auth";
import { ACCOUNT_TYPE_LABEL, num, today } from "../lib/format";
import { dateVal, reqStr, text, toList, type Body } from "../lib/validate";
import { BizError } from "../lib/errors";
import { listAccounts, listJournal, postJournal, profitSummary, trialBalance } from "../services/accounting";
import type { AppEnv } from "../types";
import { Empty, Money, PageHeader } from "../views/components";
import { redirectOk, render } from "../views/render";

const MANUAL_ROWS = 4;

function parseAmount(v: string, label: string): number {
  if (!v) return 0;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new BizError(`${label}須為非負整數`);
  return n;
}

export function parseManualJournal(body: Body) {
  const accounts = toList(body.account);
  const debits = toList(body.debit);
  const credits = toList(body.credit);
  return {
    date: dateVal(body.entry_date, "傳票日期"),
    description: reqStr(body.description, "摘要", 200),
    refNo: text(body.ref_no) || null,
    lines: accounts
      .map((account, i) => ({
        account,
        debit: parseAmount(debits[i] ?? "", `第 ${i + 1} 列借方`),
        credit: parseAmount(credits[i] ?? "", `第 ${i + 1} 列貸方`),
      }))
      .filter((l) => l.account),
  };
}

export function accountingRoutes(db: DB) {
  const r = new Hono<AppEnv>();

  r.get("/", (c) => {
    const rows = trialBalance(db);
    const debit = rows.reduce((s, r) => s + r.debit, 0);
    const credit = rows.reduce((s, r) => s + r.credit, 0);
    const p = profitSummary(db);
    return render(
      c,
      "會計總覽",
      <>
        <PageHeader title="試算表">
          <a class="btn" href="/accounting/journal">
            日記簿
          </a>
          {canWrite(c.get("user")) ? (
            <a class="btn btn-primary" href="/accounting/journal/new">
              新增傳票
            </a>
          ) : null}
        </PageHeader>
        <div class="grid" style="margin-bottom:1.25rem">
          <div class="card">
            <div class="label">收入合計</div>
            <div class="value">{num(p.revenue)}</div>
          </div>
          <div class="card">
            <div class="label">費用合計（含銷貨成本）</div>
            <div class="value">{num(p.expense)}</div>
          </div>
          <div class="card">
            <div class="label">本期損益</div>
            <div class={`value ${p.profit < 0 ? "text-danger" : "text-ok"}`}>{num(p.profit)}</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>科目代號</th>
                <th>科目名稱</th>
                <th>類別</th>
                <th class="num">借方合計</th>
                <th class="num">貸方合計</th>
                <th class="num">餘額</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr>
                  <td>{a.code}</td>
                  <td>{a.name}</td>
                  <td>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                  <td class="num">
                    <Money value={a.debit} />
                  </td>
                  <td class="num">
                    <Money value={a.credit} />
                  </td>
                  <td class="num">
                    <Money value={a.balance} />
                  </td>
                </tr>
              ))}
              <tr class="total">
                <td colspan={3}>合計{debit === credit ? "（借貸平衡）" : "（借貸不平衡！）"}</td>
                <td class="num">
                  <Money value={debit} />
                </td>
                <td class="num">
                  <Money value={credit} />
                </td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </>,
    );
  });

  r.get("/journal", (c) => {
    const entries = listJournal(db, 200);
    return render(
      c,
      "日記簿",
      <>
        <PageHeader title="日記簿">
          <a class="btn" href="/accounting">
            試算表
          </a>
          {canWrite(c.get("user")) ? (
            <a class="btn btn-primary" href="/accounting/journal/new">
              新增傳票
            </a>
          ) : null}
        </PageHeader>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>傳票號</th>
                <th>摘要／科目</th>
                <th class="num">借方</th>
                <th class="num">貸方</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? <Empty cols={5} /> : null}
              {entries.map((e) => (
                <>
                  <tr class="total">
                    <td>{e.entry_date}</td>
                    <td>#{e.id}</td>
                    <td colspan={3}>
                      {e.description}
                      {e.ref_no ? <span class="muted">（{e.ref_no}）</span> : null}
                    </td>
                  </tr>
                  {e.lines.map((l) => (
                    <tr>
                      <td></td>
                      <td></td>
                      <td style={l.credit ? "padding-left:2.5rem" : ""}>
                        {l.account_code} {l.account_name}
                      </td>
                      <td class="num">{l.debit ? <Money value={l.debit} /> : ""}</td>
                      <td class="num">{l.credit ? <Money value={l.credit} /> : ""}</td>
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </>,
    );
  });

  r.get("/journal/new", (c) => {
    const accounts = listAccounts(db);
    return render(
      c,
      "新增傳票",
      <>
        <PageHeader title="新增傳票" />
        <form method="post" action="/accounting/journal" class="panel">
          <div class="form-grid">
            <label>
              傳票日期
              <input name="entry_date" type="date" value={today()} required />
            </label>
            <label>
              參考單號
              <input name="ref_no" />
            </label>
            <label class="full">
              摘要
              <input name="description" required placeholder="例：支付 12 月辦公室租金" />
            </label>
          </div>
          <div class="table-wrap" style="margin-top:1rem">
            <table>
              <thead>
                <tr>
                  <th>會計科目</th>
                  <th class="num" style="width:180px">
                    借方
                  </th>
                  <th class="num" style="width:180px">
                    貸方
                  </th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: MANUAL_ROWS }, () => (
                  <tr>
                    <td>
                      <select name="account">
                        <option value="">—</option>
                        {accounts.map((a) => (
                          <option value={a.code}>
                            {a.code} {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input name="debit" type="number" min={0} step="1" />
                    </td>
                    <td>
                      <input name="credit" type="number" min={0} step="1" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="muted">借方合計須等於貸方合計；每一列只能填寫借方或貸方其中之一。</p>
          <div class="form-actions">
            <button class="primary" type="submit">
              過帳
            </button>
            <a class="btn" href="/accounting/journal">
              取消
            </a>
          </div>
        </form>
      </>,
    );
  });

  r.post("/journal", async (c) => {
    postJournal(db, parseManualJournal(await c.req.parseBody({ all: true })));
    return redirectOk(c, "/accounting/journal", "傳票已過帳");
  });

  return r;
}
