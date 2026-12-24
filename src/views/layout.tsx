import type { Child } from "hono/jsx";
import type { User } from "../lib/auth";
import { ROLE_LABEL } from "../lib/format";

const NAV = [
  { href: "/", label: "儀表板" },
  { href: "/customers", label: "客戶" },
  { href: "/suppliers", label: "供應商" },
  { href: "/products", label: "商品" },
  { href: "/inventory", label: "庫存" },
  { href: "/purchases", label: "採購" },
  { href: "/sales", label: "銷售" },
  { href: "/accounting", label: "會計" },
  { href: "/reports", label: "報表" },
];

export const APP_NAME = "台灣 ERP";

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

export function Layout(props: {
  title: string;
  user: User | null;
  path: string;
  flash: { ok?: string; err?: string };
  children?: Child;
}) {
  const { user } = props;
  return (
    <html lang="zh-Hant-TW">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${props.title}｜${APP_NAME}`}</title>
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body>
        {user ? (
          <header class="topbar">
            <a class="brand" href="/">
              {APP_NAME}
            </a>
            <nav class="nav">
              {NAV.map((n) => (
                <a href={n.href} class={isActive(props.path, n.href) ? "active" : ""}>
                  {n.label}
                </a>
              ))}
              {user.role === "admin" ? (
                <a href="/users" class={isActive(props.path, "/users") ? "active" : ""}>
                  使用者
                </a>
              ) : null}
            </nav>
            <div class="who">
              <span>
                {user.name}（{ROLE_LABEL[user.role]}）
              </span>
              <form method="post" action="/logout">
                <button class="sm" type="submit">
                  登出
                </button>
              </form>
            </div>
          </header>
        ) : null}
        <main class="container">
          {props.flash.ok ? <div class="flash ok">{props.flash.ok}</div> : null}
          {props.flash.err ? <div class="flash err">{props.flash.err}</div> : null}
          {props.children}
        </main>
        <script src="/assets/app.js" defer></script>
      </body>
    </html>
  );
}
