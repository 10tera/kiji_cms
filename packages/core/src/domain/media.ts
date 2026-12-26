import * as v from "valibot";
import { positiveIntegerText } from "./positive-integer-text";
import { toRandomText } from "./random-text";

/** 1 ファイルの上限（10 MB。ADR 0011 の論点 7） */
export const MAX_MEDIA_SIZE = 10 * 1024 * 1024;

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
