import { all, get, insert, tx, type DB } from "../db";
import { BizError } from "../lib/errors";

export interface JournalLineInput {
  account: string;
  debit?: number;
  credit?: number;
}

export interface JournalInput {
  date: string;
  description: string;
  refNo?: string | null;
  lines: JournalLineInput[];
}

export interface Account {
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "expense";
}

export const ACC = {
  cash: "1111",
  bank: "1113",
  inputTax: "1147",
  receivable: "1191",
  inventory: "1301",
  payable: "2171",
  outputTax: "2204",
  capital: "3101",
  sales: "4111",
  cogs: "5111",
  inventoryLoss: "5122",
} as const;

export function listAccounts(db: DB): Account[] {
  return all<Account>(db, "SELECT * FROM accounts ORDER BY code");
}

export function postJournal(db: DB, input: JournalInput): number {
  const lines = input.lines
    .map((l) => ({ account: l.account, debit: Math.round(l.debit ?? 0), credit: Math.round(l.credit ?? 0) }))
    .filter((l) => l.debit !== 0 || l.credit !== 0);
  if (lines.length < 2) throw new BizError("傳票至少需要兩筆分錄");
  for (const l of lines) {
    if (!Number.isFinite(l.debit) || !Number.isFinite(l.credit)) throw new BizError("借貸金額必須是數字");
    if (l.debit < 0 || l.credit < 0) throw new BizError("借貸金額不可為負數");
    if (l.debit > 0 && l.credit > 0) throw new BizError("同一分錄不可同時有借方與貸方金額");
  }
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  if (debit !== credit) throw new BizError(`借貸不平衡：借方 ${debit}，貸方 ${credit}`);
  if (!input.description.trim()) throw new BizError("請填寫傳票摘要");

  return tx(db, () => {
    const id = insert(
      db,
      "INSERT INTO journal_entries (entry_date, description, ref_no) VALUES (?, ?, ?)",
      input.date,
      input.description,
      input.refNo ?? null,
    );
    for (const l of lines) {
      if (!get(db, "SELECT 1 FROM accounts WHERE code = ?", l.account)) {
        throw new BizError(`會計科目不存在：${l.account}`);
      }
      insert(
        db,
        "INSERT INTO journal_lines (entry_id, account_code, debit, credit) VALUES (?, ?, ?, ?)",
        id,
        l.account,
        l.debit,
        l.credit,
      );
    }
    return id;
  });
}

export interface TrialBalanceRow extends Account {
  debit: number;
  credit: number;
  balance: number;
}

export function trialBalance(db: DB): TrialBalanceRow[] {
  const rows = all<Omit<TrialBalanceRow, "balance">>(
    db,
    `SELECT a.code, a.name, a.type, COALESCE(SUM(l.debit), 0) AS debit, COALESCE(SUM(l.credit), 0) AS credit
     FROM accounts a LEFT JOIN journal_lines l ON l.account_code = a.code
     GROUP BY a.code ORDER BY a.code`,
  );
  return rows.map((r) => ({
    ...r,
    balance: r.type === "asset" || r.type === "expense" ? r.debit - r.credit : r.credit - r.debit,
  }));
}

export function accountBalance(db: DB, code: string): number {
  return trialBalance(db).find((r) => r.code === code)?.balance ?? 0;
}

export function profitSummary(db: DB) {
  const tb = trialBalance(db);
  const revenue = tb.filter((r) => r.type === "revenue").reduce((s, r) => s + r.balance, 0);
  const expense = tb.filter((r) => r.type === "expense").reduce((s, r) => s + r.balance, 0);
  return { revenue, expense, profit: revenue - expense };
}

export interface JournalEntry {
  id: number;
  entry_date: string;
  description: string;
  ref_no: string | null;
  created_at: string;
  lines: { account_code: string; account_name: string; debit: number; credit: number }[];
}

export function listJournal(db: DB, limit = 100): JournalEntry[] {
  const entries = all<Omit<JournalEntry, "lines">>(
    db,
    "SELECT * FROM journal_entries ORDER BY entry_date DESC, id DESC LIMIT ?",
    limit,
  );
  if (entries.length === 0) return [];
  const lines = all<JournalEntry["lines"][number] & { entry_id: number }>(
    db,
    `SELECT l.entry_id, l.account_code, a.name AS account_name, l.debit, l.credit
     FROM journal_lines l JOIN accounts a ON a.code = l.account_code
     WHERE l.entry_id IN (${entries.map(() => "?").join(",")}) ORDER BY l.id`,
    ...entries.map((e) => e.id),
  );
  return entries.map((e) => ({ ...e, lines: lines.filter((l) => l.entry_id === e.id) }));
}
