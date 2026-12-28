import * as v from "valibot";
import { imageExtensions } from "./image-type";
import { pageParamsEntries } from "./page-params";
import { positiveIntegerText } from "./positive-integer-text";
import { toRandomText } from "./random-text";

const MEGABYTE = 1024 * 1024;

/**
 * 1 ファイルの上限の既定値（10 MB。ADR 0011 の論点 7）。サーバーは設定の値を使う（ADR 0034）。
 * 管理画面も設定の値を使うようにしたら消す
 */
export const MAX_MEDIA_SIZE = 10 * MEGABYTE;

/**
 * 1 ファイルの上限の設定（バイト。ADR 0034）。1〜50 MB で、1 MB の倍数に限る。
 * 最大は、Cloudflare の Free・Pro のドメインで Worker が受け取れる本文（100 MB）に、余裕をもって収まる大きさ
 */
export const maxMediaSizeSchema = v.pipe(
  v.number(),
  v.minValue(MEGABYTE),
  v.maxValue(50 * MEGABYTE),
  v.multipleOf(MEGABYTE),
);

const MAX_FILENAME_LENGTH = 255;
// JPEG と GIF が表せる最大の幅と高さ
const MAX_DIMENSION = 65_535;
// 1 文字 5 ビットなので 160 ビット分。画像の URL は API キーなしで読めるので、推測できない長さにする
const KEY_RANDOM_LENGTH = 32;

/** メディア（画像 1 枚）のメタデータ（ADR 0011 の論点 7・8、ADR 0014）。ファイルの中身は `Storage` に `key` で置く */
export interface Media {
  /** UUID v7（ADR 0014）。作ったときに振り、変えない。画像のフィールドと使用箇所はこの ID でつなぐ */
  readonly id: string;
  /** ストレージのキーで、公開 API の URL（`/v1/media/:key`）にも出る。推測できないランダムな名前にする（ADR 0016） */
  readonly key: string;
  /** アップロードしたときのファイル名 */
  readonly filename: string;
  readonly contentType: string;
  /** バイト数 */
  readonly size: number;
  readonly width: number;
  readonly height: number;
  readonly createdAt: Temporal.Instant;
  /** アップロードした編集者の ID */
  readonly createdBy: string;
}

/** アップロードのクエリの検証（ADR 0015 の論点 4）。幅と高さは、ブラウザで測った値を信じる */
export const mediaUploadParamsSchema = v.object({
  filename: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(),
    v.maxLength(MAX_FILENAME_LENGTH),
  ),
  width: positiveIntegerText(MAX_DIMENSION),
  height: positiveIntegerText(MAX_DIMENSION),
});
export type MediaUploadParams = v.InferOutput<typeof mediaUploadParamsSchema>;

/** 新しいメディアのキーを作る。URL から画像の種類が分かるように、拡張子を付ける */
export function createMediaKey(extension: string): string {
  const random = crypto.getRandomValues(new Uint8Array(KEY_RANDOM_LENGTH));
  return `${toRandomText(random)}.${extension}`;
}

const mediaKeySchema = v.pipe(
  v.string(),
  v.regex(
    new RegExp(
      `^[a-z0-9]{${KEY_RANDOM_LENGTH}}\\.(?:${imageExtensions.join("|")})$`,
    ),
  ),
);

/**
 * `createMediaKey` で作った形のキーか。公開 API は API キーなしで画像を返すので、この形でないものは読みに行かない。
 * 同じバケットに置いたほかのファイルを読まれることと、長すぎる名前を R2 が例外にすることを防ぐ
 */
export function isMediaKey(value: string): boolean {
  return v.is(mediaKeySchema, value);
}

/** 一覧のクエリの検証。並びは新しい順だけ */
export const mediaListParamsSchema = v.object(pageParamsEntries);
export type MediaListParams = v.InferOutput<typeof mediaListParamsSchema>;

/** 一覧の 1 ページと、ページ分けをする前の総件数 */
export interface MediaPage {
  readonly media: readonly Media[];
  readonly totalCount: number;
}

/**
 * メディアを使っているコンテンツ 1 件。下書きだけで使っているものも含む（ADR 0011 の論点 8）。
 * 画面からそのコンテンツを開けるように、コレクションの名前も持つ
 */
export interface MediaUsage {
  readonly contentId: string;
  /** オブジェクト形式は null */
  readonly slug: string | null;
  readonly collection: { readonly name: string; readonly label: string };
}

/** 一度に返す使用箇所の数の上限。共通の画像は多くのコンテンツで使われうるので、全件は返さない */
export const MAX_LISTED_USAGES = 100;

/** 使用箇所の先頭の `MAX_LISTED_USAGES` 件と、上限をかける前の総件数 */
export interface MediaUsages {
  readonly usages: readonly MediaUsage[];
  readonly usageCount: number;
}
