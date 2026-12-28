import { defineMessages } from "@/shared/lib/i18n";

// shared/ui の部品の文言（shadcn/ui の CLI の出力にあった英語を置き換えたもの）。部品ごとにまとめる
export const messages = defineMessages({
  ja: {
    dialog: {
      /** ダイアログを閉じるボタン（読み上げ用の名前と、フッターのボタン） */
      close: "閉じる",
    },
    toast: {
      /** トーストを並べる領域の読み上げ用の名前 */
      region: "通知",
      /** トーストを閉じるボタンの読み上げ用の名前 */
      close: "通知を閉じる",
    },
    loading: {
      loading: "読み込んでいます…",
      offline:
        "オフラインのため、読み込めません。つながると自動で読み込みます。",
    },
    pages: {
      label: "ページ送り",
      previous: "前へ",
      next: "次へ",
      position: "{page} / {pageCount} ページ（全 {totalCount} 件）",
    },
  },
});
