import * as v from "valibot";
import { labelSchema } from "./field";
import { toRandomText } from "./random-text";

// 公開 API のキー（ADR 0011 の論点 9、ADR 0016 の論点 4）。コードに紛れ込んだときに見つけやすいように、決まった文字列で始める
const API_KEY_MARK = "kiji_";
// 1 文字 5 ビットなので 200 ビット分。推測できない長さなので、DB には salt なしの SHA-256 だけを残す
const RANDOM_LENGTH = 40;
// 一覧でどのキーかを見分けるために残す、印のあとの文字数。DB の CHECK 制約は 4〜8 文字。残りの 32 文字（160 ビット）は残さない
const PREFIX_RANDOM_LENGTH = 8;

/** 発行した API キー 1 つ。値もハッシュも持たない（値は発行したときに一度だけ見せる。ADR 0011） */
export interface ApiKey {
  /** UUID v7（ADR 0014） */
  readonly id: string;
  /** 一覧で用途を見分けるための名前（「本番サイト用」など）。重なってもよい */
  readonly name: string;
  /** 値の先頭の数文字 */
  readonly keyPrefix: string;
  readonly createdAt: Temporal.Instant;
  /** 失効した日時。有効なら null */
  readonly revokedAt: Temporal.Instant | null;
}

/** API キーを発行するときの入力の検証。管理 API のリクエストと、管理画面のフォームで同じものを使う */
export const newApiKeySchema = v.strictObject({ name: labelSchema });

/** API キーを発行するときの入力（検証を通ったもの） */
export type NewApiKey = v.InferOutput<typeof newApiKeySchema>;

/** 新しい API キーの値を作る。`random` はテストで値を固定するためのもので、普段は省く */
export function createApiKeyValue(
  random: Uint8Array = crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH)),
): string {
  if (random.length !== RANDOM_LENGTH) {
    throw new RangeError(
      `乱数は ${RANDOM_LENGTH} バイト渡す: ${random.length}`,
    );
  }
  return API_KEY_MARK + toRandomText(random);
}

/** API キーらしい文字列か。長さや文字は見ない（あとで作り方を変えても、発行済みのキーを使えるように） */
export function looksLikeApiKey(value: string): boolean {
  return value.startsWith(API_KEY_MARK);
}

/** 一覧でどのキーかを見分けるための、先頭の数文字 */
export function apiKeyPrefix(value: string): string {
  return value.slice(0, API_KEY_MARK.length + PREFIX_RANDOM_LENGTH);
}

/** DB に残し、照合に使うハッシュ（SHA-256 の 16 進数の小文字） */
export async function hashApiKey(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
