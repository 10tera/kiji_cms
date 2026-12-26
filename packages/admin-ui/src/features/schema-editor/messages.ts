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
      actions: "操作",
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
    edit: {
      open: "編集",
      /** 同じ文言のボタンが並ぶので、どのフィールドのボタンかを読み上げで伝える */
      openLabel: "「{label}」を編集",
      title: "フィールドを編集",
      fixed: "ID は {id}、種類は{type}です。ID と種類は変えられません。",
      labelHint: "入力画面に表示する名前です。",
      description: "説明文",
      descriptionHint: "入力欄の下に表示します。空でもかまいません。",
      versionConflict:
        "ほかの人が先に更新しました。このダイアログを閉じて、最新の内容を確かめてから、編集し直してください。",
      submit: "保存",
      saved: "「{label}」を保存しました",
    },
    move: {
      up: "「{label}」を上へ移動",
      down: "「{label}」を下へ移動",
      /** 読み上げ用 */
      moved: "「{label}」を {count} 件中 {position} 番目に移動しました",
      versionConflict:
        "ほかの人が先に更新したため、移動しませんでした。最新の並びを確かめてから、もう一度移動してください。",
    },
    cancel: "キャンセル",
    empty: "フィールドはまだありません",
    loading: "読み込んでいます…",
    /** 名前で引くので、ほかの人が名前を変えたあとも「見つからない」になる */
    notFound:
      "コレクションが見つかりませんでした。名前が変わったか、削除された可能性があります。",
    retry: "もう一度読み込む",
  },
});
