// 管理 API のクライアント（ADR 0017）。api-admin の AdminApp の型だけを import し、Hono の hc でルートの型を共有する
// （値を import するとサーバーのコードがバンドルに入るので、oxlint の no-restricted-imports で import type に限っている）。
// 管理画面と管理 API は同じホスト（admin.<domain>）にあるので、パスだけで呼ぶ。Access のクッキーは同じオリジンなので送られる
import type { AdminApp } from "@kiji/api-admin";
import { hc } from "hono/client";
import { apiErrorFrom, NetworkError } from "@/shared/lib/api-error";

export type AdminApiClient = ReturnType<typeof hc<AdminApp>>;

/**
 * 管理 API のクライアントを作る。呼んだ結果は次のどれかになる。成功しなかった応答を例外にするのはここだけにして、
 * API を呼ぶ関数（data/）ごとに確かめ忘れないようにする
 * - 成功した応答（2xx）: そのまま返す。`res.json()` に AdminApp から引いた型が付く
 * - 成功しなかった応答: `ApiError` を投げる（401 なら QueryClient の共通の処理がページを読み込み直す。コンテンツの編集画面での操作は除く。ADR 0030）
 * - 管理 API に届かなかった: `NetworkError` を投げる
 *
 * `fetchImpl` はテストで差し替えるためのもの
 */
export function createAdminApiClient(
  // ブラウザの fetch をそのまま渡すと this が外れて Illegal invocation になるので、関数で包んで呼ぶ
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): AdminApiClient {
  return hc<AdminApp>("/", {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      let response: Response;
      try {
        response = await fetchImpl(input, init);
      } catch (error) {
        // TanStack Query が取り消したリクエスト（画面を離れたなど）は通信の失敗ではないので、包まずにそのまま投げる。
        // abort(reason) で理由を渡すと fetch はその理由で失敗し、AbortError の DOMException とは限らないので、signal も見る
        if (
          init?.signal?.aborted === true ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          throw error;
        }
        throw new NetworkError(error);
      }
      if (!response.ok) {
        throw await apiErrorFrom(response);
      }
      return response;
    },
  });
}

/** 管理画面で共有する管理 API のクライアント。data/ の取得と、機能の書き込みで使う */
export const adminApi = createAdminApiClient();
