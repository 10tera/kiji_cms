// 管理画面の UI 文言の小さな仕組み（ADR 0018 の論点 5 の A、ADR 0017）。ライブラリは使わない。
// - 文言は機能ごとの messages.ts に、ロケールごとの辞書として defineMessages で書く
// - キーはネストしてよく、画面ではプロパティで引く（`t("a.b")` のような文字列のキーは使わない。存在しないキーは型エラーになる）
// - 日本語の辞書が形の元になる。ほかのロケールの辞書は同じ形（キーの過不足なし）でなければ型エラーになる
// - 空の文言は型で防げないので、すべての messages.ts をテストで確かめる（i18n.test.ts）
// - 変数は文言に `{max}` のように書き、formatMessage で埋め込む（辞書の値を文字列だけに保ち、空の文言のテストをそのまま使うため）
// 複数形・日付や数値の書式は、まだ仕組みを持たない。必要になったら Intl を使って足す

/** UI で使えるロケール。Phase 2「管理画面の UI 文言を i18n 化する」で "en" を足す */
export const LOCALES = ["ja"] as const;

/** UI のロケール */
export type Locale = (typeof LOCALES)[number];

/** 既定のロケール。辞書の形の元になる */
const DEFAULT_LOCALE = "ja" satisfies Locale;

/** 文字列が UI のロケールかどうか（localStorage などの外から来た値を確かめる） */
export function hasLocale(value: string): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

/** 1 つの機能の辞書。値は画面に出す文字列か、入れ子の辞書 */
export type MessageTree = { readonly [key: string]: string | MessageTree };

/** 辞書の形。文字列のリテラル型を string に広げ、ほかのロケールの辞書がキーだけをそろえればよいようにする */
export type MessageShape<T extends MessageTree> = {
  readonly [K in keyof T]: T[K] extends MessageTree
    ? MessageShape<T[K]>
    : string;
};

/**
 * ロケールの一覧 L に対する辞書。どのロケールの辞書も既定のロケール D の辞書と同じ形（キーの過不足なし）で、D の辞書から
 * キーの補完のための型を取る。ロケールの一覧を引数で受けるのは、今の LOCALES にないロケールでも型のテストを書けるようにするため
 */
export type LocaleMessages<
  L extends string,
  D extends L,
  T extends MessageTree,
> = {
  readonly [K in L]: MessageShape<T>;
} & { readonly [K in D]: T };

/** 管理画面のロケールごとの辞書 */
export type Messages<T extends MessageTree> = LocaleMessages<
  Locale,
  typeof DEFAULT_LOCALE,
  T
>;

/**
 * 機能の辞書を定義する。キーの補完が効き、ロケールの間でキーがそろっていることを型で確かめる。
 * 余分なキーはオブジェクトリテラルの検査で弾くので、辞書は別の変数に入れずに、この引数にリテラルで直接書く
 */
export function defineMessages<const T extends MessageTree>(
  messages: Messages<T>,
): Messages<T> {
  return messages;
}

/** 今の UI のロケール。Phase 2 で、編集者が選んだロケール（localStorage）か、ブラウザの言語から決める */
function currentLocale(): Locale {
  return DEFAULT_LOCALE;
}

/** React の外（起動の前のエラーの表示など）で辞書を引く */
export function messagesFor<T extends MessageTree>(
  messages: Messages<T>,
): MessageShape<T> {
  return messages[currentLocale()];
}

/**
 * コンポーネントの中で辞書を引く。今は messagesFor と同じだが、Phase 2 でロケールを切り替えたときに画面が描き直されるように、
 * コンポーネントからはこちらを使う
 */
export function useMessages<T extends MessageTree>(
  messages: Messages<T>,
): MessageShape<T> {
  return messagesFor(messages);
}

/** 文言の `{名前}` を値に置き換える。渡していない名前は、間違いに気づけるようにそのまま残す */
export function formatMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replaceAll(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder,
  );
}

/** 辞書の中の空の文言のパス（"a.b" の形）を返す。テストで、すべてのロケールの辞書を確かめるために使う */
export function emptyMessagePaths(tree: MessageTree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") {
      return value.trim() === "" ? [path] : [];
    }
    return emptyMessagePaths(value, path);
  });
}
