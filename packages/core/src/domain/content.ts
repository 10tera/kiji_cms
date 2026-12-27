import * as v from "valibot";
import { targetIdSchema } from "./collection";
import type { ContentData } from "./content-data";
import { MAX_LIMIT, pageParamsEntries } from "./page-params";
import { positiveIntegerText } from "./positive-integer-text";
import { err, ok, type Result, type ServiceError } from "./result";
import { slugSchema } from "./slug";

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

/** 公開中の画像のうち、公開 API が返すのに要るもの */
interface PublishedImage {
  /** 公開 API の URL（`/v1/media/:key`）に使う名前 */
  readonly key: string;
  readonly width: number;
  readonly height: number;
}

/** 公開中のコンテンツ 1 件の、ある 1 つのロケールの姿。公開 API に渡すので、下書き・版・編集者は持たない */
export interface PublishedContent extends Pick<
  Content,
  "id" | "slug" | "createdAt" | "updatedAt"
> {
  readonly publishedAt: Temporal.Instant;
  readonly revisedAt: Temporal.Instant;
  /** 公開中の中身 */
  readonly data: ContentData;
  /** 中身の画像を、メディアの ID で引くためのもの。中身で使っていない画像が入っていることもある */
  readonly images: ReadonlyMap<string, PublishedImage>;
}

/** コンテンツの状態を決める */
export function contentStatus({
  draft,
  published,
}: Pick<Content, "draft" | "published">): ContentStatus {
  if (published === null) return "draft";
  return draft === null ? "published" : "published_with_draft";
}

/**
 * リクエストで受け取る中身。ここでは JSON のオブジェクトであることだけを見る。
 * フィールド定義に沿っているかは、コレクションを引いてから `createContentDataSchema` で確かめる
 */
const sentDataSchema = v.custom<Readonly<Record<string, unknown>>>(
  (data) => typeof data === "object" && data !== null && !Array.isArray(data),
  "Content data must be an object.",
);

/** 読んだときの版（楽観ロック。ADR 0014・0015） */
const versionSchema = v.pipe(v.number(), v.integer(), v.minValue(1));

/**
 * コンテンツを作るときの入力の検証。管理 API のリクエストと、管理画面で同じものを使う（ADR 0013）。
 */
export const newContentSchema = v.strictObject({
  /** 作る先として見ていたコレクションの内部の ID */
  collectionId: targetIdSchema,
  /** 省くと自動で振る。オブジェクト形式では指定できない */
  slug: v.optional(slugSchema),
  data: sentDataSchema,
});
export type NewContentInput = v.InferOutput<typeof newContentSchema>;

/** 下書きを保存するときの入力の検証。`data` で下書き全体を置き換える（省いた項目は値なしになる） */
export const draftInputSchema = v.strictObject({
  version: versionSchema,
  data: sentDataSchema,
});
export type DraftInput = v.InferOutput<typeof draftInputSchema>;

/**
 * スラッグを変えるときの入力の検証。スラッグは中身ではなくロケールで共通のものなので、ロケールごとの版は受け取らない（ADR 0015・0018）
 */
export const slugInputSchema = v.strictObject({ slug: slugSchema });
export type SlugInput = v.InferOutput<typeof slugInputSchema>;

/** 公開するときの入力の検証。`data` があればそれを保存して公開し、省けば今の下書きを公開する（ADR 0015 の論点 3） */
export const publishInputSchema = v.strictObject({
  version: versionSchema,
  data: v.optional(sentDataSchema),
});
export type PublishInput = v.InferOutput<typeof publishInputSchema>;

/** 非公開にするときの入力の検証 */
export const unpublishInputSchema = v.strictObject({ version: versionSchema });
export type UnpublishInput = v.InferOutput<typeof unpublishInputSchema>;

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
  /**
   * 省くと、すべての状態を返す。`published` は、サイトに出ているものすべて（`published_with_draft` も含む）を返す
   * （2026-12-26 に人間が決定）。ほかの 2 つは、その状態のものだけを返す
   */
  readonly status?: ContentStatus;
  /** 中身から項目ごと省くフィールドの ID。長い文章を何件分も読んで、メモリの上限を超えないように、DB からも読まない */
  readonly omitFieldIds: readonly string[];
  readonly orderBy: ContentOrderKey;
  readonly direction: "asc" | "desc";
  readonly limit: number;
  readonly offset: number;
}

/** `orders` に指定できる値。先頭に `-` を付けると降順（公開 API と同じ書き方。ADR 0016） */
const contentOrders = [
  "createdAt",
  "-createdAt",
  "updatedAt",
  "-updatedAt",
  "publishedAt",
  "-publishedAt",
  "revisedAt",
  "-revisedAt",
] as const satisfies readonly (ContentOrderKey | `-${ContentOrderKey}`)[];

function parseOrder(
  order: (typeof contentOrders)[number],
): Pick<ContentListQuery, "orderBy" | "direction"> {
  switch (order) {
    case "-createdAt":
      return { orderBy: "createdAt", direction: "desc" };
    case "-updatedAt":
      return { orderBy: "updatedAt", direction: "desc" };
    case "-publishedAt":
      return { orderBy: "publishedAt", direction: "desc" };
    case "-revisedAt":
      return { orderBy: "revisedAt", direction: "desc" };
    default:
      return { orderBy: order, direction: "asc" };
  }
}

/** `orders` の検証。省くと `fallback` の順にする */
const ordersSchema = (fallback: (typeof contentOrders)[number]) =>
  v.pipe(
    v.optional(v.picklist(contentOrders), fallback),
    v.transform(parseOrder),
  );

/** 管理 API の一覧のクエリの検証（ADR 0015 の論点 6）。省くと、更新が新しい順の 1 ページ目を 20 件返す */
export const contentListParamsSchema = v.object({
  ...pageParamsEntries,
  orders: ordersSchema("-updatedAt"),
  /** 絞り込みの意味は `ContentListQuery` の `status` と同じ */
  status: v.optional(v.picklist(contentStatuses)),
});
export type ContentListParams = v.InferOutput<typeof contentListParamsSchema>;

/** 一覧の 1 ページと、ページ分けをする前の総件数 */
export interface ContentPage {
  readonly contents: readonly Content[];
  readonly totalCount: number;
}

const MAX_OFFSET = 1_000_000;

// 公開 API は、対応していないクエリを無視せずに断る（2026-12-26 に人間が決定）。無視すると、`?filters=` などを付けたサイトが、
// 絞り込めていないことに気づけない

/** 公開 API の 1 件の取得のクエリの検証 */
const publishedContentParamsSchema = v.strictObject({
  /** 指定されたロケール（なければ空）。使えるかはサービスが設定と比べる */
  locale: v.pipe(
    v.optional(v.union([v.string(), v.array(v.string())]), []),
    v.transform((locale) => [locale].flat()),
  ),
});
export type PublishedContentParams = v.InferOutput<
  typeof publishedContentParamsSchema
>;

/** 公開 API の一覧のクエリの検証（ADR 0016 の論点 3）。省くと、公開日時が新しい順に、はじめの 10 件を返す */
const publishedListParamsSchema = v.strictObject({
  ...publishedContentParamsSchema.entries,
  offset: v.optional(
    v.pipe(
      v.string(),
      v.regex(/^(0|[1-9][0-9]*)$/, "Must be a non-negative integer."),
      v.transform(Number),
      v.maxValue(MAX_OFFSET),
    ),
    "0",
  ),
  limit: v.optional(positiveIntegerText(MAX_LIMIT), "10"),
  orders: ordersSchema("-publishedAt"),
});
export type PublishedListParams = v.InferOutput<
  typeof publishedListParamsSchema
>;

/** 同じ項目が 2 回以上あれば、1 つ目だけを見て通さないように配列で渡す */
type PublicQuery = Readonly<Record<string, string | readonly string[]>>;

/** 公開 API の 1 件の取得のクエリを読む */
export function parsePublishedContentParams(query: PublicQuery) {
  return parsePublicQuery(publishedContentParamsSchema, query);
}

/** 公開 API の一覧のクエリを読む */
export function parsePublishedListParams(query: PublicQuery) {
  return parsePublicQuery(publishedListParamsSchema, query);
}

/** 合わなければ、管理 API の検証のエラーと同じ形の `details.issues` を持つ `invalid_request` を返す */
function parsePublicQuery<T>(
  schema: v.GenericSchema<unknown, T>,
  query: PublicQuery,
): Result<T, ServiceError<"invalid_request">> {
  const parsed = v.safeParse(schema, query);
  if (parsed.success) return ok(parsed.output);
  return err({
    code: "invalid_request",
    details: {
      issues: parsed.issues.map(({ path = [], message }) => ({
        path: path.map(({ key }) => key),
        message,
      })),
    },
  });
}

/** 公開 API の一覧の 1 ページと、ページ分けをする前の総件数 */
export interface PublishedContentPage {
  readonly contents: readonly PublishedContent[];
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
