import * as v from "valibot";

/**
 * コンテンツのロケール（`ja`・`en-US` など。ADR 0018）。BCP 47 の言語タグの正規の形に限る。
 * 同じ言語を指す別の書き方（`en-us` と `en-US`、古いコードの `iw` と今の `he`）を、別のロケールとして保存しないため
 */
export const localeSchema = v.pipe(
  v.string(),
  v.check(isCanonicalLocale, "Invalid locale."),
);

function isCanonicalLocale(text: string): boolean {
  try {
    return Intl.getCanonicalLocales(text)[0] === text;
  } catch {
    // 言語タグの形でないものは RangeError になる
    return false;
  }
}
