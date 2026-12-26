import * as v from "valibot";
import type { Field } from "./field";
import { isInstantText } from "./instant";
import { isPlainDateText } from "./plain-date";

// コンテンツの中身（フィールドの ID をキーにした JSON）の検証（ADR 0011 の論点 5、ADR 0013 の論点 4）。
// コレクションのフィールド定義から組み立て、管理 API と管理画面のフォームで同じものを使う。
// 画像がメディア一覧にあるかは、ここでは確かめられない（DB の外部キーで守る。ADR 0014）

/**
 * 画像のフィールドの値。alt はメディアではなく使う側に持つ（ADR 0011 の論点 8）。
 * 飾りの画像では空の alt が正しいので、空文字を許す
 */
const imageValueSchema = v.strictObject({
  mediaId: v.pipe(v.string(), v.uuid()),
  alt: v.string(),
});
export type ImageValue = v.InferOutput<typeof imageValueSchema>;

/** フィールド 1 つの値。日付と日時は、保存する形の文字列（plain-date.ts・instant.ts） */
export type ContentValue = string | number | boolean | ImageValue;

/** コンテンツの中身。検証を通ったものは定義にあるキーがすべてそろい、値がないものは null になる */
export type ContentData = Record<string, ContentValue | null>;

/** 検証する前の中身。値がないものは、項目を省いても null・undefined でもよい */
type ContentDataInput = Record<string, ContentValue | null | undefined>;

/**
 * 何のための検証か。下書きでは値の型と形だけを確かめ、必須と、フィールドの設定による条件（文字数・範囲・整数・選択肢）は
 * 公開するときだけ確かめる（2026-12-26 に人間が決定）。書きかけの記事や、設定を厳しくして条件に合わなくなった下書きも保存できるようにするため
 */
export type ContentStage = "draft" | "publish";

type ValueSchema = v.GenericSchema<ContentValue, ContentValue | null>;
type EntrySchema = v.GenericSchema<
  ContentValue | null | undefined,
  ContentValue | null
>;

// 文字数は UTF-16 の単位で数える（HTML の `maxlength` と同じ。絵文字などは 2 以上になる）。
// 数え方をあとから緩めても保存済みの記事は条件を満たしたままだが、厳しくすると食い違うので、厳しいほうから始める
const maxLength = (limit = Number.POSITIVE_INFINITY) =>
  v.maxLength<string, number>(limit);

/**
 * 空文字と空白だけの文字列を null にそろえ、残りだけを `rules` で検証する。
 * 入力欄を空にすると空文字になる。「値がない」の表し方が 2 つあると、必須の判定や公開 API の `null` と食い違うため
 */
const blankToNull = (rules: v.GenericSchema<string, string>): ValueSchema =>
  v.pipe(
    v.string(),
    v.transform((text) => (text.trim() === "" ? null : text)),
    v.nullable(rules),
  );

function createValueSchema(field: Field, stage: ContentStage): ValueSchema {
  const isPublish = stage === "publish";
  switch (field.type) {
    case "text": {
      const line = v.pipe(
        v.string(),
        v.regex(/^[^\r\n]*$/, "Line breaks are not allowed."),
      );
      return blankToNull(
        isPublish ? v.pipe(line, maxLength(field.maxLength)) : line,
      );
    }
    case "textarea":
      return blankToNull(
        isPublish ? v.pipe(v.string(), maxLength(field.maxLength)) : v.string(),
      );
    case "number": {
      const finite = v.pipe(v.number(), v.finite());
      if (!isPublish) {
        return finite;
      }
      const { min = -Infinity, max = Infinity } = field;
      const range = v.pipe(finite, v.minValue(min), v.maxValue(max));
      return field.integer ? v.pipe(range, v.integer()) : range;
    }
    case "date":
      return blankToNull(
        v.pipe(v.string(), v.check(isPlainDateText, "Invalid date.")),
      );
    case "datetime":
      return blankToNull(
        v.pipe(v.string(), v.check(isInstantText, "Invalid datetime.")),
      );
    case "select":
      return blankToNull(isPublish ? v.picklist(field.options) : v.string());
    case "boolean":
      return v.boolean();
    case "image":
      return imageValueSchema;
    default:
      // 種類を足して書き忘れたら、型チェックで気づけるようにする
      return field satisfies never;
  }
}

function createEntrySchema(field: Field, stage: ContentStage): EntrySchema {
  const value = v.nullish(createValueSchema(field, stage), null);
  // 値がないエラーの種類を、項目がないときも null のときも `non_nullable` にそろえる（フォームで「必須」の文言に変えられるように）
  // 型を書き換えるのは、nonNullable が入力の型からも null を外し、既定値に null を渡せなくなるため（実行時は null を受け取ってエラーにする）
  return stage === "publish" && field.required
    ? v.optional(v.nonNullable(value) as EntrySchema, null)
    : value;
}

/**
 * フィールド定義から、コンテンツの中身のスキーマを組み立てる。
 * 定義にない項目はエラーにせず取り除く。フィールドを消しても記事の JSON には値が残るので（ADR 0011 の論点 5）、
 * エラーにすると、その下書きを保存も公開もできなくなる
 */
export function createContentDataSchema(
  fields: readonly Field[],
  stage: ContentStage,
): v.GenericSchema<ContentDataInput, ContentData> {
  return v.pipe(
    // v.object は配列も通し、定義にない項目として要素を取り除くので、形の違う入力が「全部の値がない中身」になってしまう
    v.custom<ContentDataInput>(
      (data) => !Array.isArray(data),
      "Content data must be an object.",
    ),
    v.object(
      Object.fromEntries(
        fields.map((field) => [field.id, createEntrySchema(field, stage)]),
      ),
    ),
  );
}

/**
 * 新しく作るコンテンツの、送られてこなかった必須の真偽値を、フィールド定義の既定値で埋める。任意の真偽値は値がないまま始める（ADR 0027）。
 * 既定値は作るときの値なので、保存のときには使わない（`null` を送ったものは、値なしとして残す）
 */
export function fillInitialValues(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const initialValues = fields
    .filter((field) => field.type === "boolean" && field.required)
    .filter((field) => !Object.hasOwn(data, field.id))
    .map((field) => [field.id, field.default] as const);
  return { ...data, ...Object.fromEntries(initialValues) };
}

/** 保存した中身から、今のフィールド定義にあるものだけを定義の順に取り出す。あとから足したフィールドは null になる */
export function pickFields(
  fields: readonly Field[],
  data: ContentData,
): ContentData {
  return Object.fromEntries(
    fields.map(({ id }) => [
      id,
      Object.hasOwn(data, id) ? (data[id] ?? null) : null,
    ]),
  );
}

/**
 * 公開中の中身を、公開 API で返す値にする。今のフィールド定義にあるものだけを返し、値がなければ null にする。
 * 必須のフィールドは、既定値があればそれを返す（ADR 0011 の論点 5）。今の定義で既定値を持つのは、必須の真偽値だけ（ADR 0027）
 */
export function toPublicData(
  fields: readonly Field[],
  data: ContentData,
): ContentData {
  const picked = pickFields(fields, data);
  const defaults = fields
    .filter((field) => field.type === "boolean" && field.required)
    .filter((field) => picked[field.id] === null)
    .map((field) => [field.id, field.default] as const);
  return { ...picked, ...Object.fromEntries(defaults) };
}

/**
 * 1 回に保存できる中身の大きさの上限（保存する形の JSON の UTF-8 のバイト数。2026-12-26 に人間が決定）。
 * D1 の 1 行は 2,000,000 バイトまでで、下書きと公開中の中身が同じ行に入るので、その半分より少し小さくする
 */
export const maxContentDataBytes = 900_000;

/**
 * 中身が、保存できる大きさに収まっているか。値がない項目は数えない。保存するときに省いた項目を null で埋めるので、
 * 数えると、上限の近くで保存できた下書きを、そのまま公開できないことがある
 */
export function fitsContentDataLimit(
  data: Readonly<Record<string, unknown>>,
): boolean {
  const present = Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== null),
  );
  return (
    new TextEncoder().encode(JSON.stringify(present)).length <=
    maxContentDataBytes
  );
}

/** 一覧に出す中身。1 件ごとに全文を返すと応答が大きくなりすぎるので、長い文章の種類は項目ごと省く */
export function omitLongText(
  fields: readonly Field[],
  data: ContentData,
): ContentData {
  const longTextIds = new Set(
    fields.filter(({ type }) => type === "textarea").map(({ id }) => id),
  );
  return Object.fromEntries(
    Object.entries(data).filter(([id]) => !longTextIds.has(id)),
  );
}

const storedValueSchema = v.nullable(
  v.union([
    v.string(),
    v.pipe(v.number(), v.finite()),
    v.boolean(),
    imageValueSchema,
  ]),
);

/**
 * DB に保存した中身の検証。値の形だけを確かめ、フィールド定義とは比べない。
 * フィールドを消したり条件を厳しくしたりしたあとの下書きは今の定義に合わないことがあり、
 * ここで弾くと、開いて直すこともできなくなる（ADR 0011 の論点 5）
 */
export const storedContentDataSchema: v.GenericSchema<unknown, ContentData> =
  // v.record は `prototype` などのキーを黙って取り除く。フィールドの ID に使える名前なので、値が消えたことに気づけない
  v.custom<ContentData>(
    (data) =>
      typeof data === "object" &&
      data !== null &&
      !Array.isArray(data) &&
      Object.values(data).every((value) => v.is(storedValueSchema, value)),
    "Stored content data is malformed.",
  );

/** 中身が使っている画像のメディアの ID を、重なりなく集める（`media_usages` に記録する。ADR 0014） */
export function collectMediaIds(
  ...contents: readonly (ContentData | null)[]
): string[] {
  const ids = contents
    .flatMap((data) => Object.values(data ?? {}))
    .filter((value) => typeof value === "object" && value !== null)
    .map((image) => image.mediaId);
  return [...new Set(ids)];
}
