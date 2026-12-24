import { existsSync, rmSync } from "node:fs";
import { openDb } from "./index";
import { seedDemo } from "./seed";

const cmd = process.argv[2];
const path = process.env.DB_PATH ?? "data/erp.sqlite";

switch (cmd) {
  case "migrate": {
    openDb(path).close();
    console.log(`資料庫結構已更新：${path}`);
    break;
  }
  case "seed": {
    const db = openDb(path);
    await seedDemo(db);
    db.close();
    break;
  }
  case "reset": {
    for (const f of [path, `${path}-wal`, `${path}-shm`]) if (existsSync(f)) rmSync(f);
    const db = openDb(path);
    await seedDemo(db);
    db.close();
    console.log(`資料庫已重建：${path}`);
    break;
  }
  default:
    console.log("用法：bun src/db/cli.ts <migrate|seed|reset>");
    process.exit(1);
}
