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
      actions: "操作",
    },
    kinds: {
      list: "リスト形式",
      object: "オブジェクト形式",
    },
    create: {
      open: "コレクションを作成",
      title: "コレクションを作成",
      description: "フィールドは、作成したあとで追加します。",
      kindHint:
        "リスト形式はブログのように複数のコンテンツを、オブジェクト形式はサイトの設定のように 1 件だけのコンテンツを持ちます。形式はあとから変えられません。",
      submit: "作成",
      created: "「{label}」を作成しました",
    },
    edit: {
      open: "編集",
      /** 同じ文言のボタンが並ぶので、どのコレクションのボタンかを読み上げで伝える */
      openLabel: "「{label}」を編集",
      title: "コレクションを編集",
      kind: "形式は{kind}です。形式は変えられません。",
      nameChanged:
        "公開 API の URL が /v1/{before} から /v1/{after} に変わります。古い URL はすぐに 404 になるので、サイト側の URL も変えてください。",
      versionConflict:
        "ほかの人が先に更新しました。このダイアログを閉じて、一覧で最新の内容を確かめてから、編集し直してください。",
      submit: "保存",
      saved: "「{label}」を保存しました",
    },
    delete: {
      open: "削除",
      openLabel: "「{label}」を削除",
      title: "「{label}」を削除しますか？",
      description:
        "このコレクションの中のコンテンツもすべて削除します。元に戻せません。公開 API の /v1/{name} も使えなくなります。",
      confirmLabel:
        "確認のため、コレクションの名前「{name}」を入力してください",
      mismatch: "コレクションの名前と一致しません。",
      submit: "削除する",
      deleted: "「{label}」を削除しました",
    },
    /** 編集と削除で共通。名前で引くので、ほかの人が名前を変えたあとも「見つからない」になる */
    notFound:
      "見つかりませんでした。ほかの人が名前を変えたか、削除した可能性があります。このダイアログを閉じて、一覧を確かめてください。",
    /** 作成と編集で共通の欄の文言 */
    fields: {
      labelHint: "管理画面に表示する名前です。",
      nameHint:
        "公開 API の URL に使います。英小文字で始め、英小文字・数字・「-」・「_」だけを使えます。",
      namePattern:
        "英小文字で始め、英小文字・数字・「-」・「_」だけで入力してください。",
      nameReserved: "この名前は使えません。別の名前を入力してください。",
    },
    cancel: "キャンセル",
    empty: "コレクションはまだありません",
    loading: "読み込んでいます…",
    retry: "もう一度読み込む",
  },
});
