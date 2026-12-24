import { createApp } from "./app";
import { openDb } from "./db";
import { ensureAdmin } from "./db/seed";

const db = openDb();
await ensureAdmin(db);

const port = Number(process.env.PORT ?? 3000);
console.log(`台灣 ERP 已啟動：http://localhost:${port}`);

export default {
  port,
  fetch: createApp(db).fetch,
};
