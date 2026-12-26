import type { Auth, AuthIdentity } from "@kiji/core";

// ローカル開発（wrangler dev）では Access を通らないので、決まった編集者として扱う（ADR 0009）。
// 本番と同じく、管理 API のミドルウェアが初めてのリクエストで `editors` に登録する（ADR 0025）
const LOCAL_DEV_IDENTITY: AuthIdentity = {
  authId: "local-dev",
  email: "dev@localhost",
};

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1"]);

/**
 * ローカル開発用の `Auth` を使ってよいかを判定する（ADR 0009）。
 *
 * 環境変数 `KIJI_DEV_AUTH` が `"1"` で、**かつ** リクエストのホスト名が `localhost`・`127.0.0.1` のときだけ true。
 * 本番の設定に `KIJI_DEV_AUTH` を誤って入れても、本番のホスト名ではこの条件を満たさないので、認証を素通りしない。
 */
export function isLocalDevAuthEnabled(
  request: Request,
  devAuthFlag: string | undefined,
): boolean {
  if (devAuthFlag !== "1") {
    return false;
  }
  return LOCAL_HOSTNAMES.has(new URL(request.url).hostname);
}

/**
 * ローカル開発でだけ決まった編集者を返し、それ以外は `fallback`（本番の `Auth`）に任せる `Auth` を作る（ADR 0009）。
 *
 * 素通りする `Auth` を単体で公開すると、判定を通さずに `Adapters` に渡せてしまうので、判定と組み合わせた形だけを公開する。
 * `apps/admin-worker` では `withLocalDevAuth(createAccessAuth(...), env.KIJI_DEV_AUTH)` のように使う。
 */
export function withLocalDevAuth(
  fallback: Auth,
  devAuthFlag: string | undefined,
): Auth {
  return {
    authenticate: async (request) =>
      isLocalDevAuthEnabled(request, devAuthFlag)
        ? LOCAL_DEV_IDENTITY
        : fallback.authenticate(request),
  };
}
