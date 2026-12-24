# 台灣 ERP（tw-erp）

以 **Bun + Hono + SQLite** 打造的正體中文 ERP 系統，適合台灣中小企業的進銷存與簡易會計需求。
伺服器端以 Hono JSX 渲染頁面，不需前端建置流程；資料存在單一 SQLite 檔案，備份只要複製檔案即可。

## 功能

| 模組 | 內容 |
| --- | --- |
| 儀表板 | 本月銷貨、應收應付、現金、存貨價值、累計損益、近六個月銷貨趨勢、低庫存警示 |
| 客戶／供應商 | 代碼、名稱、統一編號（8 碼驗證）、聯絡資訊，支援搜尋 |
| 商品 | 料號、分類、單位、售價、安全庫存、啟用／停用 |
| 庫存 | 異動紀錄（採購入庫、銷貨出庫、盤點調整），**移動平均成本法** |
| 採購 | 採購單（草稿 → 入庫／作廢）、付款登錄、自動產生應付帳款傳票 |
| 銷售 | 銷貨單（草稿 → 出貨／作廢）、庫存不足檢查、收款登錄、自動認列收入與銷貨成本 |
| 會計 | 複式簿記、試算表、日記簿、手動傳票（借貸平衡檢查） |
| 報表 | 應收帳齡分析、應付明細、客戶銷售排行、商品毛利排行、存貨評價表 |
| 使用者 | 系統管理員／一般人員／唯讀檢視 三種角色 |
| REST API | `/api/v1/*`，Bearer token 驗證 |

金額一律以新臺幣整數計算，營業稅 5%（四捨五入）。

## 快速開始

需求：[Bun](https://bun.sh) 1.1 以上。

```bash
pnpm install          # 或 bun install
bun run db:reset      # 建立資料庫並匯入示範資料（會清除既有資料）
bun run dev           # 開發模式（熱重載），預設 http://localhost:3000
```

示範帳號：

| 帳號 | 密碼 | 角色 |
| --- | --- | --- |
| admin | admin1234 | 系統管理員 |
| staff | staff1234 | 一般人員 |
| viewer | viewer1234 | 唯讀檢視 |

若不匯入示範資料，首次啟動時會自動建立 `admin` 帳號（密碼取自 `ADMIN_PASSWORD`，未設定則為 `admin1234`），請登入後立即修改。

## 指令

| 指令 | 說明 |
| --- | --- |
| `bun run dev` | 開發模式（`bun --hot`） |
| `bun run start` | 正式啟動 |
| `bun run db:migrate` | 套用資料庫結構更新 |
| `bun run db:seed` | 匯入示範資料（資料庫已有商品時略過） |
| `bun run db:reset` | 刪除資料庫並重建示範資料 |
| `bun test` | 執行測試 |
| `bun run typecheck` | TypeScript 型別檢查 |

## 環境變數

| 變數 | 預設值 | 說明 |
| --- | --- | --- |
| `PORT` | `3000` | 服務埠號 |
| `DB_PATH` | `data/erp.sqlite` | SQLite 檔案路徑 |
| `ADMIN_PASSWORD` | `admin1234` | 首次啟動建立的管理員密碼 |
| `NODE_ENV` | — | 設為 `production` 時 session cookie 加上 `Secure` |

## 會計處理

系統在業務事件發生時自動產生傳票，試算表隨時保持借貸平衡：

| 事件 | 借方 | 貸方 |
| --- | --- | --- |
| 採購入庫 | 1301 存貨、1147 進項稅額 | 2171 應付帳款 |
| 支付貨款 | 2171 應付帳款 | 1111 現金／1113 銀行存款 |
| 銷貨出庫 | 1191 應收帳款；5111 銷貨成本 | 4111 銷貨收入、2204 銷項稅額；1301 存貨 |
| 收取貨款 | 1111 現金／1113 銀行存款 | 1191 應收帳款 |
| 盤損／盤盈 | 5122 存貨盤損（益）／1301 存貨 | 1301 存貨／5122 存貨盤損（益） |

其他費用（租金、薪資等）可由「會計 → 新增傳票」手動過帳。

## REST API

先取得 token：

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "content-type: application/json" \
  -d '{"username":"admin","password":"admin1234"}'
```

之後在標頭帶上 `Authorization: Bearer <token>`。主要端點：

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| GET | `/api/v1/me` | 目前使用者 |
| GET | `/api/v1/dashboard` | 儀表板數據 |
| GET／POST | `/api/v1/customers`、`/api/v1/suppliers` | 客戶／供應商 |
| GET／POST | `/api/v1/products` | 商品 |
| GET | `/api/v1/inventory/movements?productId=` | 庫存異動 |
| POST | `/api/v1/inventory/adjust` | 庫存調整 `{ productId, qty, note }` |
| GET／POST | `/api/v1/purchase-orders` | 採購單 `{ partyId, orderDate, items: [{ productId, qty, unitPrice }] }` |
| POST | `/api/v1/purchase-orders/:id/receive` | 入庫 |
| GET／POST | `/api/v1/sales-orders` | 銷貨單（格式同採購單） |
| POST | `/api/v1/sales-orders/:id/ship` | 出貨 |
| POST | `/api/v1/{purchase,sales}-orders/:id/cancel` | 作廢草稿 |
| POST | `/api/v1/{purchase,sales}-orders/:id/payments` | 收付款 `{ amount, method: cash/bank/check, paidAt }` |
| GET／POST | `/api/v1/journal` | 日記簿／手動傳票 |
| GET | `/api/v1/accounts` | 會計科目 |
| GET | `/api/v1/reports/trial-balance` | 試算表 |
| GET | `/api/v1/reports/receivables`、`/api/v1/reports/payables` | 應收／應付未結明細 |

錯誤一律回傳 `{ "error": "正體中文錯誤訊息" }`。

## 專案結構

```
src/
  index.ts          進入點（Bun.serve）
  app.tsx           組裝路由、權限、錯誤處理
  db/               SQLite 連線、migration、示範資料、CLI
  lib/              登入與 session、驗證、格式化、錯誤
  services/         業務邏輯（主檔、庫存、訂單、會計、報表）
  routes/           頁面與 API 路由
  views/            版面、共用元件、CSS／JS
test/               bun test 測試
```

## 安全性

- 密碼以 `Bun.password`（argon2id）雜湊
- Session 存於資料庫，cookie 為 `HttpOnly`、`SameSite=Lax`
- 表單請求以 Hono `csrf` 中介層檢查來源
- 所有 SQL 皆使用參數化查詢
- 唯讀角色在伺服器端即拒絕所有寫入請求

## 授權

MIT
