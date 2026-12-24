import { Database, type SQLQueryBindings } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { migrate } from "./migrations";

export type DB = Database;
export type Bind = SQLQueryBindings;

export function openDb(path = process.env.DB_PATH ?? "data/erp.sqlite"): DB {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
}

export function all<T>(db: DB, sql: string, ...params: Bind[]): T[] {
  return db.query(sql).all(...params) as T[];
}

export function get<T>(db: DB, sql: string, ...params: Bind[]): T | null {
  return (db.query(sql).get(...params) as T | null) ?? null;
}

export function run(db: DB, sql: string, ...params: Bind[]) {
  return db.query(sql).run(...params);
}

export function insert(db: DB, sql: string, ...params: Bind[]): number {
  return Number(run(db, sql, ...params).lastInsertRowid);
}

export function tx<T>(db: DB, fn: () => T): T {
  return db.transaction(fn)();
}
