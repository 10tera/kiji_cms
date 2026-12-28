import type { QueryClient } from "@tanstack/react-query";
import { createRouter, type RouterHistory } from "@tanstack/react-router";
import { ErrorScreen } from "@/shared/ui/error-screen";
import { routeTree } from "./routeTree.gen";

export interface RouterContext {
  queryClient: QueryClient;
}

export function createAppRouter(options: {
  queryClient: QueryClient;
  // テストではメモリ上の履歴を渡す。省略するとブラウザの履歴を使う
  history?: RouterHistory;
}) {
  return createRouter({
    routeTree,
    context: { queryClient: options.queryClient },
    history: options.history,
    // ルートの loader で取ったデータは TanStack Query のキャッシュに任せるので、
    // Router 側では loader の結果をキャッシュしない
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    // 描画に失敗した画面の中身だけを置き換え、ヘッダーのメニューは残す。ないと、__root.tsx の
    // errorComponent がページ全体を置き換え、メニューも消える
    defaultErrorComponent: ErrorScreen,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
