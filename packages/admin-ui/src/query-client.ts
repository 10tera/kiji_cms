import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // 管理画面は編集中の画面に戻るたびに取り直すと、入力中のフォームの初期値が変わってしまうので、
        // フォーカスでの再取得はしない。最新にしたいときは保存後に invalidate する
        refetchOnWindowFocus: false,
      },
    },
  });
}
