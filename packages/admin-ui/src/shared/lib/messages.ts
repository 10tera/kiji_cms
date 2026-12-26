import { defineMessages } from "./i18n";

// shared/lib の文言。エラーを画面の文言に変える表（error-message.ts）で使う
export const messages = defineMessages({
  ja: {
    invalidRequest: "送った内容の形が正しくありません。",
    unauthenticated:
      "ログインが切れました。ページを読み込み直してください。解決しない場合は管理者に連絡してください。",
    notFound: "見つかりませんでした。削除された可能性があります。",
    versionConflict:
      "ほかの人が先に更新しました。読み込み直して、変更を入れ直してください。",
    slugTaken: "このスラッグはすでに使われています。",
    nameTaken: "この名前はすでに使われています。",
    mediaInUse: "このファイルはコンテンツで使われているため、削除できません。",
    mediaNotFound:
      "選んだ画像が見つかりませんでした。削除された可能性があります。画像を選び直してください。",
    contentExists:
      "このコレクションのコンテンツはすでに作られています。読み込み直してください。",
    noDraft: "公開する下書きがありません。",
    notPublished: "このコンテンツは公開されていません。",
    contentTooLarge:
      "内容が大きすぎるため、保存できませんでした。文章を短くするか、いくつかに分けてください。",
    validationFailed: "入力に誤りがあります。各欄の表示を確かめてください。",
    schemaChangeRejected:
      "公開中のコンテンツと合わない変更のため、保存できませんでした。",
    forbidden: "この操作をする権限がありません。",
    validation: {
      required: "入力してください。",
      maxLength: "{max} 文字以内で入力してください。",
      invalid: "正しい値を入力してください。",
    },
    network: "通信できませんでした。ネットワークの状態を確かめてください。",
    unknown: "問題が起きました。時間をおいてやり直してください。",
  },
});
