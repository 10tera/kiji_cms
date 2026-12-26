import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    /** コレクションが取れるまでの見出し */
    title: "コンテンツ",
    titleOf: "「{label}」のコンテンツ",
    /** 表の説明（読み上げ用） */
    caption: "コンテンツの一覧",
    columns: { title: "タイトル", slug: "スラッグ", status: "状態" },
    statuses: {
      draft: "下書き",
      published: "公開中",
      published_with_draft: "公開中（下書きあり）",
    },
    untitled: "（タイトルなし）",
    empty: "コンテンツはまだありません",
    /** 消されて件数が減ったときなど */
    emptyPage: "このページにはコンテンツがありません",
    loading: "読み込んでいます…",
    retry: "もう一度読み込む",
    pages: {
      label: "ページ送り",
      previous: "前へ",
      next: "次へ",
      position: "{page} / {pageCount} ページ（全 {totalCount} 件）",
    },
  },
});
