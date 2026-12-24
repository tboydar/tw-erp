import { all, get, insert, run, type DB } from "../db";
import { BizError } from "./errors";
import { reqStr, text } from "./validate";

export type Role = "admin" | "staff" | "viewer";
export const ROLES: Role[] = ["admin", "staff", "viewer"];

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role;
  active: number;
}

export const SESSION_COOKIE = "erp_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const USER_COLS = "u.id, u.username, u.name, u.role, u.active";

export const canWrite = (user: User | null | undefined) => !!user && user.role !== "viewer";

export async function login(db: DB, username: string, password: string): Promise<string | null> {
  const row = get<User & { password_hash: string }>(
    db,
    "SELECT * FROM users WHERE username = ? AND active = 1",
    username,
  );
  if (!row || !(await Bun.password.verify(password, row.password_hash))) return null;
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
  run(db, "DELETE FROM sessions WHERE expires_at < ?", Date.now());
  run(db, "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", token, row.id, Date.now() + SESSION_TTL_MS);
  return token;
}

export function userFromToken(db: DB, token: string): User | null {
  return get<User>(
    db,
    `SELECT ${USER_COLS} FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ? AND u.active = 1`,
    token,
    Date.now(),
  );
}

export function logout(db: DB, token: string) {
  run(db, "DELETE FROM sessions WHERE token = ?", token);
}

function checkPassword(password: string) {
  if (password.length < 8) throw new BizError("密碼長度至少 8 個字元");
  return password;
}

function checkRole(v: unknown): Role {
  const role = text(v) as Role;
  if (!ROLES.includes(role)) throw new BizError("角色不正確");
  return role;
}

export async function createUser(
  db: DB,
  input: { username: unknown; password: unknown; name: unknown; role: unknown },
): Promise<number> {
  const username = reqStr(input.username, "帳號", 30);
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) throw new BizError("帳號僅能使用英數字與 _ . -");
  const name = reqStr(input.name, "姓名", 50);
  const role = checkRole(input.role);
  const hash = await Bun.password.hash(checkPassword(text(input.password)));
  return insert(
    db,
    "INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)",
    username,
    hash,
    name,
    role,
  );
}

export async function setPassword(db: DB, userId: number, password: unknown) {
  const hash = await Bun.password.hash(checkPassword(text(password)));
  run(db, "UPDATE users SET password_hash = ? WHERE id = ?", hash, userId);
  run(db, "DELETE FROM sessions WHERE user_id = ?", userId);
}

export function listUsers(db: DB) {
  return all<User & { created_at: string }>(db, `SELECT ${USER_COLS}, u.created_at FROM users u ORDER BY u.id`);
}

export function getUser(db: DB, id: number) {
  return get<User>(db, `SELECT ${USER_COLS} FROM users u WHERE u.id = ?`, id);
}

export function updateUser(db: DB, actor: User, id: number, input: { name: unknown; role: unknown; active: unknown }) {
  const target = getUser(db, id);
  if (!target) throw new BizError("找不到使用者", 404);
  const name = reqStr(input.name, "姓名", 50);
  const role = checkRole(input.role);
  const active = text(input.active) === "1" || input.active === true ? 1 : 0;
  if (target.id === actor.id && (role !== "admin" || !active)) {
    throw new BizError("無法停用自己的帳號或移除自己的管理員權限");
  }
  run(db, "UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?", name, role, active, id);
  if (!active) run(db, "DELETE FROM sessions WHERE user_id = ?", id);
}

export function userCount(db: DB): number {
  return get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users")!.n;
}
