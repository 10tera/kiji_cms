import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    title: "メディア",
    /** 画像の一覧の読み上げ用の名前 */
    listLabel: "画像の一覧",
    empty: "画像はまだありません",
    /** 消されて件数が減ったときなど */
    emptyPage: "このページには画像がありません",
    retry: "もう一度読み込む",
    /** 幅・高さ・ファイルの大きさ */
    summary: "{width} × {height}・{size}",
    upload: {
      open: "画像をアップロード",
      hint: "JPEG・PNG・WebP・GIF・AVIF を、1 枚 {max} まで送れます。",
      hintWithoutMax: "JPEG・PNG・WebP・GIF・AVIF を送れます。",
      metadataNotice:
        "写真に含まれる撮影場所などの情報も、そのまま公開されます。",
      resultsLabel: "アップロードの結果",
      progress: "{total} 枚中 {done} 枚を送りました",
      failedCount: "{count} 枚は送れませんでした",
      statuses: {
        waiting: "待っています",
        uploading: "送っています…",
        done: "送りました",
      },
      retry: "やり直す",
      /** 同じ文言のボタンが並ぶので、どのファイルのボタンかを読み上げで伝える */
      retryLabel: "「{filename}」をやり直す",
      clear: "結果を消す",
    },
    picker: {
      title: "画像を選ぶ",
      description:
        "使う画像を押してください。ここからアップロードした画像も、一覧に出たら選べます。",
      /** 記事の編集中に出す。読み込み直すと入力が消えるので、読み込み直すようには案内しない */
      loginExpired:
        "ログインが切れました。保存していない入力は、この画面に残っています。別のタブで管理画面を開いてログインし直してから、もう一度お試しください。",
    },
    usages: {
      title: "使っているコンテンツ",
      none: "どのコンテンツでも使われていません。",
      item: "{collection}：{slug}",
      more: "ほか {count} 件",
      cannotDelete:
        "使っているコンテンツからこの画像を外すと、削除できるようになります。",
    },
    delete: {
      open: "削除",
      title: "「{filename}」を削除しますか？",
      description:
        "元に戻せません。画像の URL も使えなくなります。すでに見た人のブラウザなどには、最長で 1 年残ることがあります。",
      submit: "削除する",
      deleted: "「{filename}」を削除しました",
      /** 応答を待つ間に画面を離れたあとで失敗したとき */
      failedAfterLeaving:
        "「{filename}」を削除できなかった可能性があります。メディアの一覧で確かめてください。",
    },
    cancel: "キャンセル",
  },
});
