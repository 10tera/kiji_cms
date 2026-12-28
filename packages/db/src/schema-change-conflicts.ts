import {
  findSchemaChangeProblems,
  MAX_LISTED_CONFLICTS,
  type NewFieldCondition,
  type SchemaChangeCheck,
  type SchemaChangeConflict,
  type SchemaChangeConflicts,
} from "@kiji/core";
import {
  and,
  count,
  desc,
  eq,
  isNotNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Database } from "./database";
import { contentLocales, contents } from "./schema";
import { parseStoredContentData } from "./stored-content-data";

// 新しい条件を満たさない公開中の記事を探す（ADR 0033）。記事の全文を読み込まないように SQL でしぼり、
// 文字数だけは SQLite が UTF-16 で数えられないので、SQL で決められないものを core の規則で確かめる

// 本文を 1 回に読む量の上限。D1 のクエリの結果は 50 MB までで、中身は 1 件 900 KB まであるので、件数だけでは収まらない。
// 送るときのエスケープで 2 倍ほどに増えることと、Worker のメモリ（128 MB）も考えて小さめにする
const MAX_READ_BYTES = 10_000_000;
const MAX_READ_COUNT = 500;

/** 確かめた記事を、版まで含めて見分けるキー */
const contentKey = sql`(${contentLocales.contentId} || ' ' || ${contentLocales.locale} || ' ' || ${contentLocales.version})`;

const isInKeys = (keys: readonly string[]) =>
  sql`${contentKey} IN (SELECT value FROM json_each(${JSON.stringify(keys)}))`;

/**
 * 公開中の中身に、`unmet` に当たる条件があるか。条件ごとにパラメータを使うと D1 の上限（1 つの文に 100 個）を超えうるので、
 * 1 つの JSON にして渡す。`unmet` の中では、`rule.value` が条件、`rule.path` がフィールドの場所を指す
 */
const hasUnmet = (conditions: readonly NewFieldCondition[], unmet: SQL) =>
  sql`EXISTS (SELECT 1 FROM (SELECT value, '$."' || (value ->> '$.fieldId') || '"' AS path FROM json_each(${JSON.stringify(conditions)})) AS rule WHERE ${unmet})`;

const value = sql`(${contentLocales.publishedData} ->> rule.path)`;
const setting = (name: Exclude<keyof NewFieldCondition, "fieldId">) =>
  sql.raw(`(rule.value ->> '$.${name}')`);

// 比べる相手がないとき（値や条件が NULL）は NULL になり、当たらない。
// 2^53 以上の数はすべて整数。大きな数は INTEGER に変換すると値が変わるので、比べない
const certainlyUnmet = sql`(${setting("required")} AND ${value} IS NULL)
  OR length(${value}) > ${setting("maxLength")}
  OR ${value} < ${setting("min")}
  OR ${value} > ${setting("max")}
  OR (${setting("integer")} AND abs(${value}) < 9007199254740992 AND ${value} <> CAST(${value} AS INTEGER))
  OR (${setting("options")} IS NOT NULL AND ${value} NOT IN (SELECT value FROM json_each(rule.value, '$.options')))`;

// `length` は、絵文字など UTF-16 で 2 と数える文字も 1 と数える。その文字があり、2 倍すれば上限を超えるなら、SQL では決められない。
// NUL があると `length` と GLOB はそこで止まるので、それも決められない
const possiblyTooLong = sql`${setting("maxLength")} IS NOT NULL AND (
  (length(${value}) * 2 > ${setting("maxLength")} AND ${value} GLOB '*[' || char(65536) || '-' || char(1114111) || ']*')
  OR instr(${contentLocales.publishedData} -> rule.path, '\\u0000') > 0)`;

const publishedIn = (collectionId: string) =>
  and(
    eq(contents.collectionId, collectionId),
    isNotNull(contentLocales.publishedData),
  );

/**
 * まだ確かめていない公開中の記事に、満たさないかもしれないものがあるか。スキーマの保存と同じ文で使い、
 * 確かめたあとで公開された記事を見落とさないようにする。`clearedKeys` は `findSchemaChangeConflicts` が返したもの
 */
export function hasUncheckedConflict(
  collectionId: string,
  { conditions }: SchemaChangeCheck,
  clearedKeys: readonly string[],
): SQL {
  return sql`EXISTS (SELECT 1 FROM ${contents} INNER JOIN ${contentLocales} ON ${contentLocales.contentId} = ${contents.id} WHERE ${publishedIn(collectionId)} AND ${hasUnmet(conditions, sql`${certainlyUnmet} OR (${possiblyTooLong})`)} AND NOT ${isInKeys(clearedKeys)})`;
}

/**
 * 新しい条件を満たさない公開中の記事を探す。`clearedKeys` は、SQL では決められず、確かめたら満たしていた記事。
 * 読んでいる間に記事が変わり、一覧と件数がそろわなくなったら undefined を返す（探し直してもらう）
 */
export async function findSchemaChangeConflicts(
  database: Database,
  collectionId: string,
  { conditions, titleFieldId }: SchemaChangeCheck,
): Promise<
  { conflicts: SchemaChangeConflicts; clearedKeys: string[] } | undefined
> {
  const { db } = database;
  const { clearedKeys, conflictKeys } = await checkUncertainContents(
    database,
    collectionId,
    conditions,
  );

  const conditionFieldIds = conditions.map(({ fieldId }) => fieldId);
  const fieldIds =
    titleFieldId === null
      ? conditionFieldIds
      : [...conditionFieldIds, titleFieldId];
  const where = and(
    publishedIn(collectionId),
    or(hasUnmet(conditions, certainlyUnmet), isInKeys(conflictKeys)),
  );
  // 一覧と件数が食い違わないように、1 つの batch で読む
  const [rows, totals] = await database.batch([
    db
      .select({
        ...contentRef(fieldIds),
        slug: contents.slug,
        hasDraft: isNotNull(contentLocales.draftData).mapWith(Boolean),
      })
      .from(contents)
      .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
      .where(where)
      .orderBy(
        desc(contentLocales.updatedAt),
        desc(contents.id),
        contentLocales.locale,
      )
      .limit(MAX_LISTED_CONFLICTS),
    db
      .select({ value: count() })
      .from(contents)
      .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
      .where(where),
  ]);

  const details = new Map<
    string,
    Pick<SchemaChangeConflict, "title" | "problems">
  >();
  for await (const { key, data } of readPublished(database, rows, fieldIds)) {
    const title = titleFieldId === null ? null : data[titleFieldId];
    details.set(key, {
      title: typeof title === "string" ? title : null,
      problems: findSchemaChangeProblems(conditions, data),
    });
  }
  const listed = rows.flatMap((row): SchemaChangeConflict[] => {
    const detail = details.get(row.key);
    return detail
      ? [
          {
            id: row.id,
            slug: row.slug,
            locale: row.locale,
            status: row.hasDraft ? "published_with_draft" : "published",
            ...detail,
          },
        ]
      : [];
  });
  return listed.length === rows.length
    ? {
        conflicts: { contents: listed, contentCount: totals[0]?.value ?? 0 },
        clearedKeys,
      }
    : undefined;
}

/** SQL では決められない記事を読んで確かめる */
async function checkUncertainContents(
  database: Database,
  collectionId: string,
  conditions: readonly NewFieldCondition[],
): Promise<{ clearedKeys: string[]; conflictKeys: string[] }> {
  const clearedKeys: string[] = [];
  const conflictKeys: string[] = [];
  // 決められないことがあるのは文字数だけ
  const lengthConditions = conditions.filter(
    ({ maxLength }) => maxLength !== undefined,
  );
  if (lengthConditions.length > 0) {
    const fieldIds = lengthConditions.map(({ fieldId }) => fieldId);
    const refs = await database.db
      .select(contentRef(fieldIds))
      .from(contents)
      .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
      .where(
        and(
          publishedIn(collectionId),
          hasUnmet(lengthConditions, possiblyTooLong),
          sql`NOT ${hasUnmet(conditions, certainlyUnmet)}`,
        ),
      );
    for await (const { key, data } of readPublished(database, refs, fieldIds)) {
      const isUnmet =
        findSchemaChangeProblems(lengthConditions, data).length > 0;
      (isUnmet ? conflictKeys : clearedKeys).push(key);
    }
  }
  return { clearedKeys, conflictKeys };
}

/** 記事の場所と版、`fieldIds` の公開中の中身を読んだときの大きさ */
const contentRef = (fieldIds: readonly string[]) => ({
  id: contentLocales.contentId,
  locale: contentLocales.locale,
  key: sql<string>`${contentKey}`,
  bytes: sql<number>`length(CAST(${publishedFields(fieldIds)} AS BLOB))`,
});

type ContentRef = Pick<typeof contentLocales.$inferSelect, "locale"> & {
  id: string;
  key: string;
  bytes: number;
};

/**
 * 公開中の中身のうち `fieldIds` だけを、大きさで区切って読む。`key` は読んだときの版のもので、`refs` を引いたあとで変わった記事は
 * 違うキーになり、公開をやめた記事や消された記事は出てこない
 */
async function* readPublished(
  { db }: Database,
  refs: readonly ContentRef[],
  fieldIds: readonly string[],
) {
  for (const group of groupByBytes(refs)) {
    const places = JSON.stringify(group.map(({ id, locale }) => [id, locale]));
    const rows = await db
      .select({
        id: contentLocales.contentId,
        locale: contentLocales.locale,
        key: sql<string>`${contentKey}`,
        published: sql`${publishedFields(fieldIds)}`.mapWith(
          (data: string): unknown => JSON.parse(data),
        ),
      })
      .from(contentLocales)
      .where(
        and(
          isNotNull(contentLocales.publishedData),
          sql`(${contentLocales.contentId}, ${contentLocales.locale}) IN (SELECT value ->> 0, value ->> 1 FROM json_each(${places}))`,
        ),
      );
    for (const row of rows) {
      yield { key: row.key, data: parseStoredContentData(row.published, row) };
    }
  }
}

/** 1 回に読む件数と大きさの上限に収まるように分ける。1 件で上限を超えるものは、それだけで 1 組にする */
function groupByBytes(refs: readonly ContentRef[]): ContentRef[][] {
  const groups: ContentRef[][] = [];
  let group: ContentRef[] = [];
  let total = 0;
  for (const ref of refs) {
    if (
      group.length > 0 &&
      (group.length >= MAX_READ_COUNT || total + ref.bytes > MAX_READ_BYTES)
    ) {
      groups.push(group);
      group = [];
      total = 0;
    }
    group.push(ref);
    total += ref.bytes;
  }
  return group.length > 0 ? [...groups, group] : groups;
}

/** 公開中の中身のうち、要るフィールドだけの JSON を作る式。長い本文まで読み込まないようにする */
function publishedFields(fieldIds: readonly string[]): SQL {
  const ids = JSON.stringify([...new Set(fieldIds)]);
  return sql`(SELECT json_group_object(field.value, json(${contentLocales.publishedData} -> ('$."' || field.value || '"'))) FROM json_each(${ids}) AS field)`;
}
