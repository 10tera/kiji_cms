// 管理画面のコードは、どこでもグローバルの Temporal を書く（ADR 0005）。ネイティブの Temporal がないブラウザ
// （2026-12 時点では iOS Safari）でだけ、起動の前に temporal-polyfill を読み込んでグローバルに入れる。
// 動的に import するので、ネイティブで使えるブラウザでは polyfill はダウンロードされない。
// iOS Safari がネイティブに対応したら、この読み込みと依存を外す

/** polyfill を読み込む関数。テストでは偽物を渡して、読み込んだかどうかだけを確かめる */
type LoadPolyfill = () => Promise<unknown>;

const loadTemporalPolyfill: LoadPolyfill = () =>
  import("temporal-polyfill/global");

/**
 * グローバルの Temporal を使える状態にする。ネイティブにあれば何もしない。
 * scope は globalThis の代わりにテストで渡すためのもの
 */
export async function ensureTemporal(
  scope: object = globalThis,
  load: LoadPolyfill = loadTemporalPolyfill,
): Promise<void> {
  if ("Temporal" in scope) {
    return;
  }
  await load();
}
