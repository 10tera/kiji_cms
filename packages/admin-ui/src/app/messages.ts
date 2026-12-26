import { defineMessages } from "@/shared/lib/i18n";

// 入口（main.tsx）の文言。React を描画する前に出すので、messagesFor で引く
export const messages = defineMessages({
  ja: {
    loadFailed:
      "管理画面を読み込めませんでした。通信の状態を確かめて、再読み込みしてください。",
    reload: "再読み込み",
  },
});
