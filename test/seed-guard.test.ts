import { afterEach, describe, expect, test } from "bun:test";
import { openDb } from "../src/db";
import { ensureAdmin } from "../src/db/seed";
import { userCount } from "../src/lib/auth";

const originalNodeEnv = process.env.NODE_ENV;
const originalAdminPassword = process.env.ADMIN_PASSWORD;

function restoreEnv() {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalAdminPassword === undefined) delete process.env.ADMIN_PASSWORD;
  else process.env.ADMIN_PASSWORD = originalAdminPassword;
}

afterEach(restoreEnv);

describe("ensureAdmin 正式環境保護", () => {
  test("production 未設定 ADMIN_PASSWORD 時拒絕建立預設管理員", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.ADMIN_PASSWORD;
    const db = openDb(":memory:");
    try {
      await expect(ensureAdmin(db)).rejects.toThrow("ADMIN_PASSWORD");
      expect(userCount(db)).toBe(0);
    } finally {
      db.close();
    }
  });

  test("production 有設定 ADMIN_PASSWORD 時可建立管理員", async () => {
    process.env.NODE_ENV = "production";
    process.env.ADMIN_PASSWORD = "test-only-strong-password";
    const db = openDb(":memory:");
    try {
      await ensureAdmin(db);
      expect(userCount(db)).toBe(1);
      const row = db.query("SELECT username, role FROM users WHERE username = 'admin'").get() as { username: string; role: string } | null;
      expect(row).toEqual({ username: "admin", role: "admin" });
    } finally {
      db.close();
    }
  });

  test("非 production 未設定時仍可使用開發用預設密碼", async () => {
    delete process.env.NODE_ENV;
    delete process.env.ADMIN_PASSWORD;
    const db = openDb(":memory:");
    try {
      await ensureAdmin(db);
      expect(userCount(db)).toBe(1);
    } finally {
      db.close();
    }
  });
});