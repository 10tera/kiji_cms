import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    /** コレクションが取れるまでの見出し */
    title: "フィールド",
    titleOf: "「{label}」のフィールド",
    /** 表の説明（読み上げ用） */
    caption: "フィールドの一覧",
    columns: {
      label: "表示名",
      id: "ID",
      type: "種類",
      required: "必須",
    },
    types: {
      text: "テキスト",
      textarea: "テキストエリア",
      number: "数値",
      date: "日付",
      datetime: "日時",
      select: "セレクト",
      boolean: "真偽値",
      image: "画像",
    },
    required: "必須",
    optional: "任意",
    empty: "フィールドはまだありません",
    loading: "読み込んでいます…",
    /** 名前で引くので、ほかの人が名前を変えたあとも「見つからない」になる */
    notFound:
      "コレクションが見つかりませんでした。名前が変わったか、削除された可能性があります。",
    retry: "もう一度読み込む",
  },
});
