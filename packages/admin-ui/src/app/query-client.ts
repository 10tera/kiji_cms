import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { reloadForLoginInBrowser } from "@/shared/infrastructure/reload-for-login";
import { ApiError, isUnauthenticated } from "@/shared/lib/api-error";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: UnauthenticatedMeta;
    mutationMeta: UnauthenticatedMeta;
  }
}

interface UnauthenticatedMeta extends Record<string, unknown> {
  /** 401 でもページを読み込み直さない。呼ぶ側が、ログインし直すよう案内する（ADR 0030） */
  keepPageOnUnauthenticated?: boolean;
}

interface QueryClientOptions {
  /** 管理 API から 401 を受けたときの処理。既定では、ページを読み込み直して Access のログインに戻す */
  onUnauthenticated?: () => void;
}

export function createQueryClient({
  onUnauthenticated = reloadForLoginInBrowser,
}: QueryClientOptions = {}) {
  // 401 は Access のセッションが切れたということなので、どの取得・保存で受けても同じに扱う（ADR 0015 の論点 5）。
  // 入力の多い画面（コンテンツの編集）の操作だけは、meta で外す（ADR 0030）
  const handleError = (error: unknown, meta?: UnauthenticatedMeta) => {
    if (isUnauthenticated(error) && !meta?.keepPageOnUnauthenticated) {
      onUnauthenticated();
    }
  };
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, { meta }) => handleError(error, meta),
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _onMutateResult, { meta }) =>
        handleError(error, meta),
    }),
    defaultOptions: {
      queries: {
        // 管理画面は編集中の画面に戻るたびに取り直すと、入力中のフォームの初期値が変わってしまうので、
        // フォーカスでの再取得はしない。最新にしたいときは保存後に invalidate する
        refetchOnWindowFocus: false,
        retry: shouldRetry,
      },
      mutations: {
        // 既定ではオフラインの間は始まらず、理由も出ないまま、つながったときに黙って送られる。公開や削除があとから実行されないように、
        // すぐに失敗させる
        networkMode: "always",
      },
    },
  });
}

/** 4xx のうち、時間をおけば通ることがあるもの（タイムアウト、レート制限） */
const RETRYABLE_CLIENT_ERRORS: ReadonlySet<number> = new Set([408, 429]);

/**
 * 失敗した取得をやり直すか。4xx（認証切れ・見つからない・不正なリクエストなど）は、やり直しても結果が変わらないので
 * すぐに失敗にする（401 なら待たずに読み込み直せる）。通信の失敗・5xx・408・429 は、TanStack Query の既定と同じく
 * 3 回までやり直す
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    !RETRYABLE_CLIENT_ERRORS.has(error.status)
  ) {
    return false;
  }
  return failureCount < 3;
}
