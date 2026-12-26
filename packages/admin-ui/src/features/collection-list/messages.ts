import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    title: "コレクション",
    /** 表の説明（読み上げ用） */
    caption: "コレクションの一覧",
    columns: {
      label: "表示名",
      name: "名前",
      kind: "形式",
    },
    kinds: {
      list: "リスト形式",
      object: "オブジェクト形式",
    },
    empty: "コレクションはまだありません",
    loading: "読み込んでいます…",
    retry: "もう一度読み込む",
  },
});
