import { defineMessages } from "@/shared/lib/i18n";

// shared/ui の部品の文言（shadcn/ui の CLI の出力にあった英語を置き換えたもの）。部品ごとにまとめる
export const messages = defineMessages({
  ja: {
    dateTime: {
      /** 時計が戻って 2 回ある時刻を入れたとき */
      repeated:
        "夏時間の終わりなどで時計が戻るため、この時刻は 2 回あります。どちらの時刻かを選んでください。",
      earlier: "1 回目（UTC{offset}）",
      later: "2 回目（UTC{offset}）",
    },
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
    /** 描画の途中で想定外の例外が起きたとき */
    errorScreen: {
      title: "画面を表示できませんでした",
      description:
        "再読み込みしても直らないときは、管理者に連絡してください。入力中の内容があった場合は、残っていません。",
      reload: "再読み込み",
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
