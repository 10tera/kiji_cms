import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    title: "API キー",
    description:
      "サイトから公開 API で記事を読むときに使います。1 つのキーで、すべてのコレクションの公開中のコンテンツを読めます。",
    /** 表の説明（読み上げ用） */
    caption: "API キーの一覧",
    columns: {
      name: "名前",
      keyPrefix: "キーの先頭",
      status: "状態",
      actions: "操作",
    },
    status: {
      active: "有効",
      revoked: "失効済み",
    },
    issue: {
      open: "API キーを発行",
      title: "API キーを発行",
      description: "キーの値は、発行した直後に一度だけ表示します。",
      nameHint: "「本番サイト用」のように、あとで用途が分かる名前にします。",
      submit: "発行",
      /** 応答を受け取れず、発行されたかが分からないとき */
      unknownResult:
        "発行できたかどうかを確かめられませんでした。ページを読み込み直して、一覧の一番上に「{name}」が増えていたら、値はもう表示できないので失効させてください。",
      /** 送っている途中で画面を離れたあとに、発行できたとき */
      issuedAfterLeaving:
        "「{name}」を発行しましたが、画面を離れたため、値を表示できませんでした。API キーの画面で失効させて、発行し直してください。",
      /** 送っている途中で画面を離れたあとに、応答を受け取れなかったとき */
      unknownAfterLeaving:
        "「{name}」を発行できたかどうかを確かめられませんでした。API キーの画面で、一覧の一番上に増えていたら、値はもう表示できないので失効させてください。",
    },
    issued: {
      title: "API キーを発行しました",
      description:
        "この値は二度と表示できません。コピーして、安全な場所に保管してください。",
      keyLabel: "「{name}」のキー",
      copy: "コピー",
      copied: "コピーしました",
      copyFailed:
        "コピーできませんでした。選択した状態にした値を、手でコピーしてください。",
      close: "保管したので閉じる",
    },
    revoke: {
      open: "失効",
      /** 同じ文言のボタンが並び、名前も重なりうるので、どのキーのボタンかを読み上げで伝える */
      openLabel: "「{name}」（{keyPrefix}…）を失効",
      title: "「{name}」を失効させますか？",
      description:
        "{keyPrefix}… で始まるキーを使っているサイトは、すぐに公開 API を読めなくなります。元に戻せません。",
      submit: "失効させる",
      revoked: "「{name}」を失効させました",
      /** 送っている途中で画面を離れたあとの失敗 */
      failedAfterLeaving:
        "「{name}」を失効できたかどうかを確かめられませんでした。API キーの画面で状態を確かめてください。",
    },
    cancel: "キャンセル",
    empty: "API キーはまだありません",
    loading: "読み込んでいます…",
    retry: "もう一度読み込む",
  },
});
