// ID は UUID v7（RFC 9562）で作る（ADR 0014）。先頭 48 ビットがミリ秒単位の UNIX 時刻なので、作った順にほぼ並び、
// B-tree のインデックスの末尾に追記される形になる。依存を増やさないように自分で書く。
// ADR 0014 の「ID の順で作成順になる」はミリ秒単位の話で、同じミリ秒の中での順序は乱数で決まり、保証しない
// （RFC 9562 の単調増加のためのカウンタは入れていない。2026-12-24 に人間が決定）。Workers ではリクエストの処理中に
// 時計が進まないので、1 回のリクエストでまとめて作った行は作った順に並ばない。まとめて作る操作を入れるときに見直す。

/** 時刻のあとに続く乱数のバイト数（rand_a の 12 ビットと rand_b の 62 ビットを、10 バイトから取る） */
const RANDOM_BYTES = 10;
const MAX_TIMESTAMP = 2 ** 48 - 1;

/**
 * UUID v7 を小文字の 16 進数の形（`xxxxxxxx-xxxx-7xxx-[89ab]xxx-xxxxxxxxxxxx`）で作る。
 * `now` はサービスが `Clock` アダプタから渡す。`random` はテストで値を固定するためのもので、普段は省く
 */
export function createUuidV7(
  now: Temporal.Instant,
  random: Uint8Array = crypto.getRandomValues(new Uint8Array(RANDOM_BYTES)),
): string {
  if (random.length !== RANDOM_BYTES) {
    throw new RangeError(`乱数は ${RANDOM_BYTES} バイト渡す: ${random.length}`);
  }
  let timestamp = now.epochMilliseconds;
  // 48 ビットに収まるのは 1970 年から 10889 年まで
  if (timestamp < 0 || timestamp > MAX_TIMESTAMP) {
    throw new RangeError(`UUID v7 にできない時刻: ${now.toString()}`);
  }

  const bytes = new Uint8Array(16);
  // 48 ビットはビット演算（32 ビット）に収まらないので、256 で割りながら下の桁から詰める
  for (let i = 5; i >= 0; i--) {
    bytes[i] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }
  bytes.set(random, 6);
  // 7 バイト目の上位 4 ビットは版（7）、9 バイト目の上位 2 ビットは種類（0b10）
  bytes[6] = 0x70 | ((random[0] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((random[2] ?? 0) & 0x3f);

  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
