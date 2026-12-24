export const TAX_RATE = 0.05;

export const calcTax = (subtotal: number) => Math.round(subtotal * TAX_RATE);

export const num = (n: number) => Math.round(n).toLocaleString("zh-TW");

export const twd = (n: number) => `NT$ ${num(n)}`;

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function today(): string {
  return dateFmt.format(new Date());
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  draft: "草稿",
  received: "已入庫",
  shipped: "已出貨",
  cancelled: "已作廢",
};

export const ROLE_LABEL: Record<string, string> = {
  admin: "系統管理員",
  staff: "一般人員",
  viewer: "唯讀檢視",
};

export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  asset: "資產",
  liability: "負債",
  equity: "權益",
  revenue: "收入",
  expense: "費用",
};

export const MOVEMENT_LABEL: Record<string, string> = {
  purchase: "採購入庫",
  sale: "銷貨出庫",
  adjust: "庫存調整",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "現金",
  bank: "銀行轉帳",
  check: "支票",
};
