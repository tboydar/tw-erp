# 台灣 ERP（tw-erp）

以 **Bun + Hono + SQLite** 打造的正體中文 ERP 系統，適合台灣中小企業的進銷存與簡易會計需求。
伺服器端以 Hono JSX 渲染頁面，不需前端建置流程；資料存在單一 SQLite 檔案（WAL 模式），適合單機或小型團隊自架。此專案仍在早期開發階段，正式上線前請先閱讀〈支援範圍與 Roadmap〉與〈部署與備份〉。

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
bun install           # 安裝相依套件（專案以 Bun 執行）
bun run db:reset      # 建立資料庫並匯入示範資料（會清除既有資料）
bun run dev           # 開發模式（熱重載），預設 http://localhost:3000
```

**僅供開發的示範帳號**（密碼為公開範例值，請勿用於正式環境）：

| 帳號 | 密碼 | 角色 |
| --- | --- | --- |
| admin | admin1234 | 系統管理員 |
| staff | staff1234 | 一般人員 |
| viewer | viewer1234 | 唯讀檢視 |

若不匯入示範資料，首次啟動時會自動建立 `admin` 帳號：密碼取自 `ADMIN_PASSWORD`，開發環境未設定時才退回 `admin1234`。`NODE_ENV=production` 時若未設定 `ADMIN_PASSWORD`，啟動會直接失敗，避免正式站台帶著預設密碼上線。建立後請登入並立即修改密碼；`bun run db:reset` 與 `db:seed` 會建立示範帳號，請勿在正式資料庫執行。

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
| `ADMIN_PASSWORD` | 開發環境 `admin1234` | 首次啟動建立的管理員密碼；正式環境必填 |
| `NODE_ENV` | — | 設為 `production` 時 session cookie 加上 `Secure`，且未設定 `ADMIN_PASSWORD` 時拒絕建立預設管理員 |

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

## 部署與備份

資料庫預設開啟 WAL（`data/erp.sqlite-wal`、`data/erp.sqlite-shm`），**運行中直接複製 `.sqlite` 主檔可能得到不一致或缺少最新交易**。請使用 SQLite 的線上備份：

```bash
mkdir -p backups
sqlite3 data/erp.sqlite ".backup 'backups/erp-$(date +%F).sqlite'"
# 或從 SQLite 匯出乾淨副本（需可寫入目標路徑）
sqlite3 data/erp.sqlite "VACUUM INTO 'backups/erp-$(date +%F).sqlite';"
```

若只能在停機時備份，先停止服務或執行 `PRAGMA wal_checkpoint(TRUNCATE);`，再複製主檔與同名的 `-wal`／`-shm`。定期在另一個目錄還原備份並執行 `bun run db:migrate` 驗證可用性。

正式環境建議：

- 設定 `NODE_ENV=production`、高強度 `ADMIN_PASSWORD`，把 `DB_PATH` 指向持久化磁碟（例如 `/var/lib/tw-erp/erp.sqlite`），並限制檔案權限。
- 應用本身只提供 HTTP；請置於 HTTPS 反向代理（Caddy、Nginx 等）之後，否則 `Secure` session cookie 不會被送出。
- 使用 systemd、容器或 Bun 程序管理工具保持服務運行；目前未內附 Dockerfile 或 systemd unit。
- 先以單一程序實例服務同一個 SQLite 檔；需要多實例或高可用時應先評估資料庫與架構調整。

## 支援範圍與 Roadmap

**已支援**：客戶／供應商主檔、商品與庫存（移動平均成本）、採購與銷售單、收付款、複式簿記與手動傳票、試算表、應收帳齡／應付明細、客戶與商品排行、存貨評價、三種角色與 REST API。

**尚未支援（規劃中，非本版本範圍）**：

- 台灣電子發票開立、作廢、折讓與 Turnkey／加值中心介接
- 營利事業所得稅與 401 營業稅申報書產製、媒體申報檔
- 薪資計算、勞健保與勞退提繳
- 多公司、多營利事業、多幣別與匯兌評價
- 完整台灣標準會計科目表、部門／成本中心與預算
- 銀行對帳單匯入、固定資產折舊、票據管理
- 稽核軌跡、細緻權限、MFA／SSO、密碼重設與修改密碼畫面
- 附件、掃描單據、行動裝置原生 App、排程與通知

Roadmap 以「先讓小型公司能安全地日常記帳」為優先：補齊密碼管理與稽核軌跡、備份／還原文件與指令、科目表匯入，再評估電子發票與稅務申報模組。功能需求歡迎開 issue 討論，但請勿把本專案視為已完成稅務簽證或會計師查核等級的系統。

## 安全性

- 密碼以 `Bun.password`（argon2id）雜湊
- Session 存於資料庫，cookie 為 `HttpOnly`、`SameSite=Lax`；`NODE_ENV=production` 時加 `Secure`
- 表單請求以 Hono `csrf` 中介層檢查來源
- 所有 SQL 皆使用參數化查詢
- 唯讀角色在伺服器端即拒絕所有寫入請求
- 正式環境（`NODE_ENV=production`）首次啟動若未設定 `ADMIN_PASSWORD` 會拒絕建立預設管理員
- 示範帳號與 `db:seed`、`db:reset` 僅供本機展示，請勿在正式資料庫使用
- 請勿將 `.env`、資料庫檔或備份提交到版本控制

## 授權

MIT（見 [LICENSE](LICENSE)）
