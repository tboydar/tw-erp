import type { Context } from "hono";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { AppEnv } from "../types";
import { Layout } from "./layout";

export function render(c: Context<AppEnv>, title: string, body: Child) {
  const flash = { ok: c.req.query("ok"), err: c.req.query("err") };
  return c.html(
    <>
      {raw("<!DOCTYPE html>")}
      <Layout title={title} user={c.get("user") ?? null} path={c.req.path} flash={flash}>
        {body}
      </Layout>
    </>,
  );
}

export function redirectOk(c: Context<AppEnv>, path: string, msg: string) {
  return c.redirect(`${path}${path.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
}
