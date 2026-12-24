import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { DB } from "../db";
import { login, logout, SESSION_COOKIE, SESSION_TTL_MS } from "../lib/auth";
import { text } from "../lib/validate";
import type { AppEnv } from "../types";
import { APP_NAME } from "../views/layout";
import { render } from "../views/render";

function LoginForm(props: { error?: string; username?: string }) {
  return (
    <div class="login-box panel">
      <h1>{APP_NAME}</h1>
      {props.error ? <div class="flash err">{props.error}</div> : null}
      <form method="post" action="/login">
        <div class="form-grid">
          <label class="full">
            帳號
            <input name="username" value={props.username ?? ""} required autofocus autocomplete="username" />
          </label>
          <label class="full">
            密碼
            <input name="password" type="password" required autocomplete="current-password" />
          </label>
        </div>
        <div class="form-actions">
          <button class="primary" type="submit" style="width:100%">
            登入
          </button>
        </div>
      </form>
    </div>
  );
}

export function authRoutes(db: DB) {
  const r = new Hono<AppEnv>();

  r.get("/login", (c) => render(c, "登入", <LoginForm />));

  r.post("/login", async (c) => {
    const body = await c.req.parseBody();
    const username = text(body.username);
    const token = await login(db, username, text(body.password));
    if (!token) {
      c.status(401);
      return render(c, "登入", <LoginForm error="帳號或密碼錯誤" username={username} />);
    }
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_TTL_MS / 1000,
    });
    return c.redirect("/");
  });

  r.post("/logout", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) logout(db, token);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.redirect("/login");
  });

  return r;
}
