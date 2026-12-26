import type { ContentData } from "./content-data";

/**
 * コンテンツの状態（ADR 0011 の論点 4）。DB に状態の列はなく、下書きと公開中の中身の有無で決まる（ADR 0014）。
 * 下書き／公開中／公開中（下書きあり）の順
 */
export const contentStatuses = [
  "draft",
  "published",
  "published_with_draft",
] as const;
export type ContentStatus = (typeof contentStatuses)[number];

/**
 * コンテンツ 1 件の、ある 1 つのロケールの姿（ADR 0011・0018）。
 * ID・スラッグ・作成日時・作成者はロケールで共通で、`locale` から下はロケールごとに持つ
 */
export interface Content {
  /** UUID v7（ADR 0014）。作ったときに振り、変えない */
  readonly id: string;
  readonly collectionId: string;
  /** 公開 API で引く名前。コレクションの中で重ならない。オブジェクト形式は null */
  readonly slug: string | null;
  readonly createdAt: Temporal.Instant;
  /** 作った編集者の ID */
  readonly createdBy: string;
  readonly locale: string;
  /**
   * 下書きの中身。なければ null。公開中の中身と少なくとも片方はある。
   * 保存したときのフィールド定義に沿ったもので、今の定義に合うとは限らない（下書きがあってもスキーマは変えられる。ADR 0011 の論点 5）
   */
  readonly draft: ContentData | null;
  /** 公開中の中身。公開していなければ null */
  readonly published: ContentData | null;
  /** 楽観ロック用の版。作ったときは 1 で、保存・公開・非公開のたびに 1 ずつ増える（ADR 0014） */
  readonly version: number;
  readonly updatedAt: Temporal.Instant;
  /** 最後に保存・公開・非公開をした編集者の ID */
  readonly updatedBy: string;
  /** 初めて公開した日時。非公開にしても残る */
  readonly publishedAt: Temporal.Instant | null;
  /** 最後に公開した日時 */
  readonly revisedAt: Temporal.Instant | null;
}

/** 作るコンテンツ。必ず下書きとして作り（ADR 0015）、版・更新日時・更新者は作ったときの値から決まるので渡さない */
export type NewContent = Pick<
  Content,
  "id" | "collectionId" | "slug" | "createdAt" | "createdBy" | "locale"
> & { readonly draft: ContentData };

/** 一覧で並べ替えに使える日時（ADR 0014） */
export type ContentOrderKey =
  | "createdAt"
  | "updatedAt"
  | "publishedAt"
  | "revisedAt";

/** コレクションの中の一覧の条件 */
export interface ContentListQuery {
  readonly collectionId: string;
  /** このロケールの中身を持つコンテンツだけを返す */
  readonly locale: string;
  /** 省くと、すべての状態を返す */
  readonly status?: ContentStatus;
  readonly orderBy: ContentOrderKey;
  readonly direction: "asc" | "desc";
  readonly limit: number;
  readonly offset: number;
}

/** 一覧の 1 ページと、ページ分けをする前の総件数 */
export interface ContentPage {
  readonly contents: readonly Content[];
  readonly totalCount: number;
}

/** 保存・公開・非公開で書き換わるもの（1 つのロケールの分）。版はリポジトリが進める */
export type ContentChanges = Pick<
  Content,
  | "draft"
  | "published"
  | "updatedAt"
  | "updatedBy"
  | "publishedAt"
  | "revisedAt"
>;

/** だれがいつ操作したか */
interface Operation {
  readonly at: Temporal.Instant;
  /** 編集者の ID */
  readonly by: string;
}

// 状態の移り変わり（ADR 0011 の論点 4）。読んだコンテンツから書き込む値を決めるだけで、DB には触れない。
// 読んだあとでほかの人が変えていれば、書くときに楽観ロックで弾かれるので、古い値をもとにした結果は保存されない

/** 下書きを保存する。公開中の中身は変えないので、公開するまでサイトには出ない */
export function saveDraft(
  content: Content,
  draft: ContentData,
  { at, by }: Operation,
): ContentChanges {
  const { published, publishedAt, revisedAt } = content;
  return {
    draft,
    published,
    publishedAt,
    revisedAt,
    updatedAt: at,
    updatedBy: by,
  };
}

/** `data` を公開中の中身にし、下書きをなくす。公開日時は初めて公開したときのまま変えない */
export function publishContent(
  content: Content,
  data: ContentData,
  { at, by }: Operation,
): ContentChanges {
  return {
    draft: null,
    published: data,
    publishedAt: content.publishedAt ?? at,
    revisedAt: at,
    updatedAt: at,
    updatedBy: by,
  };
}

/**
 * 公開中の中身を下書きに戻す。公開していなければ null を返す。
 * 編集中の下書きがあれば、新しいほうの下書きを残し、公開中だった中身は捨てる。公開日時と改訂日時は残す
 */
export function unpublishContent(
  content: Content,
  { at, by }: Operation,
): ContentChanges | null {
  if (content.published === null) return null;
  return {
    draft: content.draft ?? content.published,
    published: null,
    publishedAt: content.publishedAt,
    revisedAt: content.revisedAt,
    updatedAt: at,
    updatedBy: by,
  };
}
