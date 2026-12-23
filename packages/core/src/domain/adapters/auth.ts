/**
 * リクエストから編集者を特定する。Cloudflare では Access の JWT を検証する（ADR 0007）。
 * 権限（役割）の判定はここでは行わず、core のサービスで行う。
 */
export interface Auth {
  /** 認証できなければ null を返す */
  authenticate(request: Request): Promise<Editor | null>;
}

export interface Editor {
  /** 認証基盤での ID（Access の JWT の `sub`） */
  id: string;
  email: string;
}
