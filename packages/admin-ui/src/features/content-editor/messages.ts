import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    /** コレクションが取れるまでの見出し */
    title: "コンテンツ",
    createTitle: "「{label}」のコンテンツを作成",
    editTitle: "「{label}」のコンテンツを編集",
    status: "状態",
    statuses: {
      draft: "下書き",
      published: "公開中",
      published_with_draft: "公開中（下書きあり）",
    },
    slug: "スラッグ",
    slugHint:
      "公開 API の URL に使います。英小文字・数字・「-」・「_」だけを使えます。空にすると、自動で決めます。",
    slugPattern: "英小文字・数字・「-」・「_」だけで入力してください。",
    requiredLabel: "{label}（必須）",
    maxLengthHint: "{max} 文字以内",
    rangeHint: "{min} 以上 {max} 以下",
    minHint: "{min} 以上",
    maxHint: "{max} 以下",
    integerHint: "整数のみ",
    /** 任意の真偽値の選択肢。未設定は、値がない状態 */
    unset: "未設定",
    on: "オン",
    off: "オフ",
    /** セレクトで、値を空にする選択肢 */
    noSelection: "（選択なし）",
    /** 今の選択肢にない値が保存されているとき */
    removedOption: "{value}（今の選択肢にありません）",
    problems: {
      number: "数で入力してください。",
      numberTooLarge: "桁が多すぎます。",
      integer: "整数で入力してください。",
      min: "{min} 以上で入力してください。",
      max: "{max} 以下で入力してください。",
      option: "選択肢から選び直してください。",
      incompleteDate: "日付を最後まで入力するか、空にしてください。",
    },
    /** 入力欄をまだ作っていない種類（日時と画像） */
    unsupported:
      "この種類の入力欄は、まだありません。保存してある値は、そのまま残ります。",
    unsupportedRequired:
      "「{labels}」は、まだ入力できないため、公開できません。下書きとしては保存できます。",
    noFields:
      "このコレクションには、まだフィールドがありません。先にフィールドを追加してください。",
    saveDraft: "下書きを保存",
    publish: "公開",
    draftSaved: "下書きを保存しました",
    published: "公開しました",
    /** 新しく作ってそのまま公開しようとして、作成だけが済んだとき */
    createdButNotPublished:
      "下書きとして保存しましたが、公開できませんでした。{reason}",
    /** 応答だけが届かず、作成は済んでいることがある。そのまま押し直すと 2 つ目ができる */
    createUnconfirmed:
      "通信できず、保存できたかを確かめられませんでした。別のタブで一覧を開き、同じものができていないかを確かめてから、もう一度保存してください。",
    // 前の保存の応答だけが届かなかったときにも起きるので、ほかの人が更新したとは言い切らない
    versionConflict:
      "開いたあとで更新されていたため、保存しませんでした。入力した内容を控えてから、ページを読み込み直してください。",
    notFound:
      "保存先が見つかりませんでした。コンテンツかコレクションが削除されたか、コレクションの名前が変わった可能性があります。",
    definitionChanged:
      "フィールドの定義が変わったため、保存しませんでした。入力した内容を控えてから、ページを読み込み直してください。",
    loginExpired:
      "ログインが切れたため、保存しませんでした。入力はこの画面に残っています。別のタブで管理画面を開いてログインし直してから、もう一度保存してください。",
    leave: {
      title: "保存していない変更があります",
      description:
        "このまま移動すると、入力した内容は消えます。残すには、編集に戻って保存してください。",
      stay: "編集を続ける",
      leave: "保存せずに移動",
      /** 送ったものは取り消せないので、「保存せずに」とは書かない */
      sending: {
        title: "まだ保存が終わっていません",
        description:
          "送った保存や公開は、このまま移動しても取り消されません。失敗したときは、入力した内容が消えます。",
        stay: "この画面で待つ",
        leave: "移動する",
      },
    },
    loading: "読み込んでいます…",
    retry: "もう一度読み込む",
  },
});
