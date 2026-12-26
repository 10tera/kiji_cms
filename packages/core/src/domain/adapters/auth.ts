/**
 * リクエストから、認証基盤が誰と認めたかを特定する。Cloudflare では Access の JWT を検証する（ADR 0007・0025）。
 * DB の編集者（`Editor`）を引くことと、権限（役割）の判定はここでは行わず、core のサービスで行う。
 */
export interface Auth {
  /** 認証できなければ null を返す */
  authenticate(request: Request): Promise<AuthIdentity | null>;
}

/**
 * 認証の結果（ADR 0025）。DB の編集者（`Editor`）とは別の型にして、認証基盤の ID を `editors.id`（作成者・更新者の列が
 * 参照する ID）と取り違えないようにする
 */
export interface AuthIdentity {
  /** 認証基盤での ID（Access の JWT の `sub`）。`editors.auth_id` に入る */
  authId: string;
  email: string;
}
