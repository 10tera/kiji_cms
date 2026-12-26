import { describe, expect, it } from "vitest";
import {
  defineMessages,
  emptyMessagePaths,
  formatMessage,
  hasLocale,
  type LocaleMessages,
  LOCALES,
  messagesFor,
  type MessageTree,
} from "./i18n";

describe("hasLocale", () => {
  it("UI のロケールなら true を返す", () => {
    expect(hasLocale("ja")).toBe(true);
  });

  it("UI のロケールでなければ false を返す", () => {
    expect(hasLocale("fr")).toBe(false);
    expect(hasLocale("")).toBe(false);
  });
});

// 型の回帰テスト。@ts-expect-error の行で型エラーが起きなくなると、typecheck が失敗する。
// ロケールの間でキーがそろっていることは、今の LOCALES（日本語だけ）では確かめられないので、英語を足した一覧で確かめる
function defineJaEn<const T extends MessageTree>(
  messages: LocaleMessages<"ja" | "en", "ja", T>,
) {
  return messages;
}

describe("辞書の型", () => {
  it("同じ形の辞書は受け付け、ネストしたキーをプロパティで引ける", () => {
    const messages = defineJaEn({
      ja: { a: "あ", b: { c: "い" } },
      en: { a: "A", b: { c: "C" } },
    });
    expect(messages.en.b.c).toBe("C");
    expect(messagesFor(defineMessages({ ja: { a: { b: "あ" } } })).a.b).toBe(
      "あ",
    );
  });

  it("キーの過不足・ロケールの欠け・存在しないキーは型エラーになる", () => {
    // @ts-expect-error ほかのロケールの辞書にキーが足りない
    defineJaEn({ ja: { a: "あ", b: { c: "い" } }, en: { a: "A", b: {} } });
    // @ts-expect-error ほかのロケールの辞書に余分なキーがある
    defineJaEn({ ja: { a: "あ" }, en: { a: "A", x: "X" } });
    // @ts-expect-error 文字列と入れ子の辞書が食い違う
    defineJaEn({ ja: { a: { b: "あ" } }, en: { a: "A" } });
    // @ts-expect-error ロケールの辞書がない
    defineJaEn({ ja: { a: "あ" } });
    // @ts-expect-error 管理画面のロケールにない辞書は書けない
    defineMessages({ ja: { a: "あ" }, xx: { a: "A" } });
    const text = messagesFor(defineMessages({ ja: { a: "あ" } }));
    // @ts-expect-error 存在しないキーは引けない
    expect(text.nope).toBeUndefined();
  });
});

describe("formatMessage", () => {
  it("{名前} を値に置き換える。値の中の記号はそのまま入れる", () => {
    expect(
      formatMessage("「{label}」は {max} 文字まで", {
        label: "$& {max}",
        max: 100,
      }),
    ).toBe("「$& {max}」は 100 文字まで");
  });

  it("渡していない名前は残す（継承したプロパティも当てない）", () => {
    expect(formatMessage("{a} {toString}", {})).toBe("{a} {toString}");
  });
});

describe("emptyMessagePaths", () => {
  it("入れ子の中の空の文言のパスを返す", () => {
    expect(
      emptyMessagePaths({ a: "あ", b: { c: "", d: { e: "  " } }, f: "" }),
    ).toEqual(["b.c", "b.d.e", "f"]);
  });

  it("空の文言がなければ空の配列を返す", () => {
    expect(emptyMessagePaths({ a: "あ", b: { c: "い" } })).toEqual([]);
  });
});

// すべての messages.ts（routes の -messages.ts を含む）を集め、どのロケールの辞書にも空の文言がないことを確かめる。
// キーの過不足は defineMessages の型で確かめるので、ここでは型で防げないものだけを見る
const modules = import.meta.glob<{
  messages: Readonly<Record<string, MessageTree>>;
}>("../../**/*messages.ts", { eager: true });

describe("すべての messages.ts", () => {
  it("1 つ以上見つかる", () => {
    expect(Object.keys(modules).length).toBeGreaterThan(0);
  });

  it.each(Object.entries(modules))("%s に空の文言がない", (_path, module) => {
    for (const locale of LOCALES) {
      // どのロケールで見つかったかが失敗の表示でわかるように、ロケールと一緒に比べる
      expect({
        locale,
        empty: emptyMessagePaths(module.messages[locale] ?? {}),
      }).toEqual({ locale, empty: [] });
    }
  });
});
