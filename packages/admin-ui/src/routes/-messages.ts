import { defineMessages } from "@/shared/lib/i18n";

// ルート（画面の組み立て）の文言。先頭の "-" は、TanStack Router にルートのファイルとして扱わせないため
export const messages = defineMessages({
  ja: {
    notFound: "ページが見つかりません",
    dashboard: "ダッシュボード",
    nav: {
      /** ヘッダーのリンクのまとまりの読み上げ用の名前 */
      label: "メイン",
      collections: "コレクション",
    },
  },
});
