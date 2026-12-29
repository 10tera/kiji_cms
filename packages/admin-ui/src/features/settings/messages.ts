import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    title: "設定",
    maxMediaSize: {
      label: "画像 1 枚の上限（MB）",
      hint: "1〜50 の整数で入力します。大きな画像は縮小されずにそのまま使われるので、上げるとサイトや管理画面の表示が遅くなることがあります。下げても、前からある画像は残ります。",
      invalid: "1〜50 の整数で入力してください。",
    },
    submit: "保存",
    saved: "設定を保存しました",
    /** 送っている途中で画面を離れたあとの失敗 */
    failedAfterLeaving:
      "設定を保存できませんでした。設定の画面で、今の値を確かめてください。",
    unchanged: "変更はありません",
    retry: "もう一度読み込む",
  },
});
