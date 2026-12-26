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
    create: {
      open: "コレクションを作成",
      title: "コレクションを作成",
      description: "フィールドは、作成したあとで追加します。",
      labelHint: "管理画面に表示する名前です。",
      nameHint:
        "公開 API の URL に使います。英小文字で始め、英小文字・数字・「-」・「_」だけを使えます。",
      kindHint:
        "リスト形式はブログのように複数のコンテンツを、オブジェクト形式はサイトの設定のように 1 件だけのコンテンツを持ちます。形式はあとから変えられません。",
      namePattern:
        "英小文字で始め、英小文字・数字・「-」・「_」だけで入力してください。",
      nameReserved: "この名前は使えません。別の名前を入力してください。",
      submit: "作成",
      cancel: "キャンセル",
      created: "「{label}」を作成しました",
    },
    empty: "コレクションはまだありません",
    loading: "読み込んでいます…",
    retry: "もう一度読み込む",
  },
});
