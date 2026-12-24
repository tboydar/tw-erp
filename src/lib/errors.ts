export type BizStatus = 400 | 403 | 404 | 409;

export class BizError extends Error {
  constructor(
    message: string,
    public status: BizStatus = 400,
  ) {
    super(message);
    this.name = "BizError";
  }
}

export function translateDbError(err: unknown): BizError | null {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("UNIQUE constraint failed")) return new BizError("資料重複：代碼或編號已存在", 409);
  if (msg.includes("FOREIGN KEY constraint failed"))
    return new BizError("此筆資料已被其他單據引用，無法刪除或變更", 409);
  if (msg.includes("CHECK constraint failed")) return new BizError("資料內容不符合規則", 400);
  return null;
}
