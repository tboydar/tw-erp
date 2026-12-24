import { Hono } from "hono";
import type { DB } from "../db";
import { createUser, getUser, listUsers, ROLES, setPassword, updateUser, type User } from "../lib/auth";
import { BizError } from "../lib/errors";
import { ROLE_LABEL } from "../lib/format";
import { idVal } from "../lib/validate";
import type { AppEnv } from "../types";
import { Field, PageHeader } from "../views/components";
import { redirectOk, render } from "../views/render";

function RoleSelect(props: { value?: string }) {
  return (
    <label>
      角色
      <select name="role">
        {ROLES.map((r) => (
          <option value={r} selected={r === (props.value ?? "staff")}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function userRoutes(db: DB) {
  const r = new Hono<AppEnv>();

  r.use("*", async (c, next) => {
    if (c.get("user").role !== "admin") throw new BizError("僅系統管理員可以管理使用者", 403);
    await next();
  });

  r.get("/", (c) => {
    const users = listUsers(db);
    return render(
      c,
      "使用者管理",
      <>
        <PageHeader title="使用者管理">
          <a class="btn btn-primary" href="/users/new">
            新增使用者
          </a>
        </PageHeader>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>帳號</th>
                <th>姓名</th>
                <th>角色</th>
                <th>狀態</th>
                <th>建立時間</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr>
                  <td>{u.username}</td>
                  <td>{u.name}</td>
                  <td>{ROLE_LABEL[u.role]}</td>
                  <td>{u.active ? "啟用" : <span class="muted">停用</span>}</td>
                  <td>{u.created_at}</td>
                  <td class="num">
                    <a class="btn btn-sm" href={`/users/${u.id}/edit`}>
                      編輯
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="muted">
          角色說明：系統管理員可管理使用者；一般人員可建立與處理單據；唯讀檢視僅能查詢。
        </p>
      </>,
    );
  });

  r.get("/new", (c) =>
    render(
      c,
      "新增使用者",
      <>
        <PageHeader title="新增使用者" />
        <form method="post" action="/users" class="panel">
          <div class="form-grid">
            <Field label="帳號" name="username" required hint="英數字與 _ . -" />
            <Field label="姓名" name="name" required />
            <Field label="密碼" name="password" type="password" required hint="至少 8 個字元" />
            <RoleSelect />
          </div>
          <div class="form-actions">
            <button class="primary" type="submit">
              建立
            </button>
            <a class="btn" href="/users">
              取消
            </a>
          </div>
        </form>
      </>,
    ),
  );

  r.post("/", async (c) => {
    const body = await c.req.parseBody();
    await createUser(db, { username: body.username, password: body.password, name: body.name, role: body.role });
    return redirectOk(c, "/users", "已新增使用者");
  });

  r.get("/:id/edit", (c) => {
    const u = getUser(db, idVal(c.req.param("id")));
    if (!u) throw new BizError("找不到使用者", 404);
    return render(c, "編輯使用者", <EditUser user={u} />);
  });

  r.post("/:id", async (c) => {
    const body = await c.req.parseBody();
    updateUser(db, c.get("user"), idVal(c.req.param("id")), { name: body.name, role: body.role, active: body.active });
    return redirectOk(c, "/users", "已更新使用者");
  });

  r.post("/:id/password", async (c) => {
    const id = idVal(c.req.param("id"));
    if (!getUser(db, id)) throw new BizError("找不到使用者", 404);
    await setPassword(db, id, (await c.req.parseBody()).password);
    return redirectOk(c, "/users", "密碼已重設");
  });

  return r;
}

function EditUser(props: { user: User }) {
  const u = props.user;
  return (
    <>
      <PageHeader title={`編輯使用者：${u.username}`} />
      <form method="post" action={`/users/${u.id}`} class="panel">
        <div class="form-grid">
          <Field label="姓名" name="name" value={u.name} required />
          <RoleSelect value={u.role} />
          <label>
            狀態
            <select name="active">
              <option value="1" selected={u.active === 1}>
                啟用
              </option>
              <option value="0" selected={u.active !== 1}>
                停用
              </option>
            </select>
          </label>
        </div>
        <div class="form-actions">
          <button class="primary" type="submit">
            儲存
          </button>
          <a class="btn" href="/users">
            取消
          </a>
        </div>
      </form>
      <form method="post" action={`/users/${u.id}/password`} class="panel">
        <h2>重設密碼</h2>
        <div class="form-grid">
          <Field label="新密碼" name="password" type="password" required hint="至少 8 個字元；重設後該使用者需重新登入" />
        </div>
        <div class="form-actions">
          <button type="submit">重設密碼</button>
        </div>
      </form>
    </>
  );
}
