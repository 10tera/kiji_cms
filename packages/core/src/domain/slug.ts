import * as v from "valibot";

// 公開 API の URL（`/v1/:collection/:slug`）にそのまま入るので、大文字や記号を許さない（ADR 0010）
const SLUG_PATTERN = /^[a-z0-9_-]+$/;
const MAX_SLUG_LENGTH = 100;

/** 人が決めるスラッグ（`kiji-start` など）の検証 */
export const slugSchema = v.pipe(
  v.string(),
  v.maxLength(MAX_SLUG_LENGTH),
  v.regex(SLUG_PATTERN),
);

// 読み間違えやすい文字（0 と o、1 と l）を除いた 32 文字。1 バイトの下位 5 ビットで選ぶと偏りがない
const RANDOM_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
// 60 ビット分あるので、同じコレクションの中で重なることはまずない（重なっても DB の一意制約で弾かれる）
const RANDOM_SLUG_LENGTH = 12;

/** スラッグを指定しないで作ったときに振る、ランダムな文字列を作る。`random` はテストで値を固定するためのもので、普段は省く */
export function createRandomSlug(
  random: Uint8Array = crypto.getRandomValues(
    new Uint8Array(RANDOM_SLUG_LENGTH),
  ),
): string {
  if (random.length !== RANDOM_SLUG_LENGTH) {
    throw new RangeError(
      `乱数は ${RANDOM_SLUG_LENGTH} バイト渡す: ${random.length}`,
    );
  }
  return Array.from(random, (byte) =>
    RANDOM_ALPHABET.charAt(byte % RANDOM_ALPHABET.length),
  ).join("");
}
