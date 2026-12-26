import * as v from "valibot";

/**
 * コレクション名に使えない名前（ADR 0016 の論点 1）。公開 API の `/v1/:collection` と同じ階層にあるパスの名前を入れる。
 * 公開 API にパスを足したら、ここにも足す
 */
export const reservedCollectionNames: readonly string[] = ["media"];

// 英小文字で始まり、英小文字・数字・`-`・`_` だけ（ADR 0016）。URL にそのまま入るので、大文字や記号を許さない
const COLLECTION_NAME_PATTERN = /^[a-z][a-z0-9_-]*$/;

// 長さの上限は ADR にはなく、URL に入れて読める長さとして決めた（実装の細部）
const MAX_COLLECTION_NAME_LENGTH = 64;

/** コレクションの URL に使う名前（`blogs` など）の検証 */
export const collectionNameSchema = v.pipe(
  v.string(),
  v.maxLength(MAX_COLLECTION_NAME_LENGTH),
  v.regex(COLLECTION_NAME_PATTERN),
  v.check(
    (name) => !reservedCollectionNames.includes(name),
    "This collection name is reserved.",
  ),
);
