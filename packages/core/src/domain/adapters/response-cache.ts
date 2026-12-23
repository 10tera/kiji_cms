/**
 * 公開 API のレスポンスのキャッシュ。名前を `Cache` にしないのは、Web 標準のグローバルな `Cache`（Cache API の型）と
 * 重なり、import を書き忘れても型エラーにならないため。
 *
 * `Cache-Control` ヘッダーの上に重ねる追加の層（docs/architecture.md「移植性」）。
 *
 * Cloudflare の Cache API はデータセンターごとなので、`delete` はそのデータセンターのキャッシュしか消せない。
 * 公開・更新時に全体のキャッシュを無効にする方法は、別の ADR で決める（ADR 0007）。
 */
export interface ResponseCache {
  get(key: string): Promise<Response | null>;
  put(key: string, response: Response): Promise<void>;
  delete(key: string): Promise<void>;
}
