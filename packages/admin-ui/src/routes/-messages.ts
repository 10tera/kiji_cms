import { defineMessages } from "@/shared/lib/i18n";

// ルート（画面の組み立て）の文言。先頭の "-" は、TanStack Router にルートのファイルとして扱わせないため
export const messages = defineMessages({
  ja: {
    notFound: "ページが見つかりません",
    dashboard: "ダッシュボード",
    /** 一覧の行から、コンテンツの一覧を開くリンク */
    contentsLink: "コンテンツ",
    contentsLinkLabel: "「{label}」のコンテンツ",
    createContent: "コンテンツを作成",
    backToContents: "コンテンツの一覧に戻る",
    /** 一覧の行から、フィールドの定義の画面を開くリンク */
    schemaLink: "フィールド",
    /** 同じ文言のリンクが並ぶので、どのコレクションのものかを読み上げで伝える */
    schemaLinkLabel: "「{label}」のフィールド",
    /** 読み上げ用 */
    contentInNewTab: "{title}（新しいタブで開く）",
    backToMedia: "メディアの一覧に戻る",
    /** 送っている途中でほかの画面に移ろうとしたときの確認 */
    leaveUploading:
      "画像を送っています。このまま移動すると、送り終えたかどうかをこの画面で確かめられません。移動しますか？",
    /** API キーを発行している途中か、発行した値を見せている間に、ほかの画面に移ろうとしたときの確認 */
    leaveApiKey:
      "API キーの値は、この画面を離れると二度と表示できません。移動しますか？",
    backToCollections: "コレクションの一覧に戻る",
    nav: {
      /** ヘッダーのリンクのまとまりの読み上げ用の名前 */
      label: "メイン",
      collections: "コレクション",
      media: "メディア",
      apiKeys: "API キー",
      settings: "設定",
    },
  },
});
