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
