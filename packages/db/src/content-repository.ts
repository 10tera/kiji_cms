import {
  collectMediaIds,
  type Content,
  type ContentChanges,
  type ContentData,
  type ContentStatus,
  err,
  formatInstant,
  ok,
  parseInstant,
  type Result,
  type ServiceError,
} from "@kiji/core";
import type { ContentRepository } from "@kiji/core/admin";
import {
  and,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  sql,
} from "drizzle-orm";
import { contentOrder } from "./content-order";
import { selectCurrentFieldIds } from "./current-field-ids";
import type { Database } from "./database";
import { isForeignKeyViolation } from "./foreign-key-violation";
import {
  collections,
  contentLocales,
  contents,
  media,
  mediaUsages,
} from "./schema";
import { parseStoredContentData } from "./stored-content-data";
import { isUniqueViolation } from "./unique-violation";
import { isVersionConflictError } from "./version-conflict";

const SLUG_COLUMNS = "contents.collection_id, contents.slug";
// スラッグのない行をコレクションごとに 1 つに限る部分インデックス（contents_collection_object_unique）の列
const OBJECT_COLUMN = "contents.collection_id";

// D1 は 1 つの文に渡せるパラメータが 100 個まで
const MEDIA_IDS_PER_STATEMENT = 100;

// 1 つの関数に渡せる引数の上限（2026-12 の D1 の資料では 127 個）に収める。
// 小さくしすぎると入れ子が深くなり、SQLite の構文解析の上限を超える（1,000 項目を 30 個ずつにすると失敗する）
const PATHS_PER_CALL = 100;

const columns = {
  id: contents.id,
  collectionId: contents.collectionId,
  slug: contents.slug,
  createdAt: contents.createdAt,
  createdBy: contents.createdBy,
  locale: contentLocales.locale,
  draftData: contentLocales.draftData,
  publishedData: contentLocales.publishedData,
  version: contentLocales.version,
  updatedAt: contentLocales.updatedAt,
  updatedBy: contentLocales.updatedBy,
  publishedAt: contentLocales.publishedAt,
  revisedAt: contentLocales.revisedAt,
};

/** コンテンツのリポジトリの Drizzle による実装（ADR 0011・0013・0014・0018） */
export function createContentRepository(database: Database): ContentRepository {
  const { db } = database;
  return {
    async list(query) {
      const where = and(
        eq(contents.collectionId, query.collectionId),
        eq(contentLocales.locale, query.locale),
        query.status && statusCondition(query.status),
      );
      const omitted = omittedPaths(query.omitFieldIds);
      // 2 つの読み取りの間に書き込みが入って件数が食い違わないように、1 つの batch で読む
      const [rows, totals] = await database.batch([
        db
          .select({
            ...columns,
            draftData: withoutFields(contentLocales.draftData, omitted),
            publishedData: withoutFields(contentLocales.publishedData, omitted),
          })
          .from(contents)
          .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
          .innerJoin(omitted.source, sql`true`)
          .where(where)
          .orderBy(...contentOrder(query))
          .limit(query.limit)
          .offset(query.offset),
        db
          .select({ value: count() })
          .from(contents)
          .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
          .where(where),
      ]);
      return {
        contents: rows.map(toContent),
        totalCount: totals[0]?.value ?? 0,
      };
    },

    async findById(collectionId, id, locale) {
      const row = await db
        .select(columns)
        .from(contents)
        .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
        .where(
          and(
            eq(contents.id, id),
            eq(contents.collectionId, collectionId),
            eq(contentLocales.locale, locale),
          ),
        )
        .get();
      return row ? toContent(row) : null;
    },

    async insert(content) {
      const createdAt = formatInstant(content.createdAt);
      try {
        await database.batch([
          db.insert(contents).values({
            id: content.id,
            collectionId: content.collectionId,
            slug: content.slug,
            createdAt,
            createdBy: content.createdBy,
          }),
          db.insert(contentLocales).values({
            contentId: content.id,
            locale: content.locale,
            draftData: content.draft,
            // 作ったときの版は 1（ADR 0014）。呼ぶ側に決めさせない
            version: 1,
            updatedAt: createdAt,
            updatedBy: content.createdBy,
          }),
          insertMediaUsages(content.id),
        ]);
        return ok(undefined);
      } catch (error) {
        if (isUniqueViolation(error, SLUG_COLUMNS)) {
          return err({ code: "slug_taken" });
        }
        if (isUniqueViolation(error, OBJECT_COLUMN)) {
          return err({ code: "content_exists" });
        }
        if (isForeignKeyViolation(error)) {
          if (!(await collectionExists(content.collectionId))) {
            return err({ code: "not_found" });
          }
          const missing = await findMissingMedia(
            sql`${content.collectionId}`,
            content.draft,
          );
          if (missing) return err(missing);
        }
        throw error;
      }
    },

    update: (id, locale, changes, readVersion) =>
      write(id, locale, changes, readVersion),

    async publish(id, locale, changes, readVersion, collectionVersion) {
      const written = await write(
        id,
        locale,
        changes,
        readVersion,
        sql`(SELECT ${collections.version} FROM ${collections} WHERE ${collections.id} = ${collectionIdOf(id)}) <> ${collectionVersion}`,
      );
      if (written.ok || written.error.code !== "version_conflict") {
        return written;
      }
      // 版が読んだときのままなら、弾いたのはほかの人の保存ではなく、コレクションの変更
      const row = await db
        .select({ version: contentLocales.version })
        .from(contentLocales)
        .where(isLocaleOf(id, locale))
        .get();
      if (!row) {
        return err({ code: "not_found" });
      }
      return row.version === readVersion
        ? err({ code: "collection_changed" })
        : written;
    },

    async updateSlug(id, slug) {
      try {
        const updated = await db
          .update(contents)
          .set({ slug })
          .where(eq(contents.id, id))
          .returning({ id: contents.id });
        return updated.length > 0 ? ok(undefined) : err({ code: "not_found" });
      } catch (error) {
        if (isUniqueViolation(error, SLUG_COLUMNS)) {
          return err({ code: "slug_taken" });
        }
        throw error;
      }
    },

    async delete(id) {
      // 中身と使用箇所は外部キーの ON DELETE CASCADE で一緒に消える（ADR 0014）。1 つの文なので batch は要らない
      await db.delete(contents).where(eq(contents.id, id));
    },
  };

  /** 1 つのロケールの中身を書き換える。`isBlocked` を渡すと、書き換えるときにそれが真なら、何も変えずに `version_conflict` を返す */
  async function write(
    id: string,
    locale: string,
    changes: ContentChanges,
    readVersion: number,
    isBlocked?: SQL,
  ): Promise<
    Result<
      void,
      ServiceError<"version_conflict" | "not_found" | "media_not_found">
    >
  > {
    try {
      const [updated] = await database.batch([
        // WHERE に「version = 読んだ版」を付けない。付けると、食い違ったときに 0 行の更新になってトリガーが動かず、
        // 後ろの使用箇所の書き換えが確定してしまう。食い違いはトリガーが弾き、batch 全体を取り消す（ADR 0014）
        db
          .update(contentLocales)
          .set({
            draftData: changes.draft,
            publishedData: changes.published,
            // `isBlocked` のときは、トリガーが必ず弾く版にして取り消す
            version: isBlocked
              ? sql`CASE WHEN ${isBlocked} THEN 0 ELSE ${readVersion + 1} END`
              : readVersion + 1,
            updatedAt: formatInstant(changes.updatedAt),
            updatedBy: changes.updatedBy,
            publishedAt:
              changes.publishedAt && formatInstant(changes.publishedAt),
            revisedAt: changes.revisedAt && formatInstant(changes.revisedAt),
          })
          .where(isLocaleOf(id, locale))
          .returning({ version: contentLocales.version }),
        db.delete(mediaUsages).where(eq(mediaUsages.contentId, id)),
        insertMediaUsages(id),
      ]);
      return updated.length > 0 ? ok(undefined) : err({ code: "not_found" });
    } catch (error) {
      if (isVersionConflictError(error)) {
        return err({ code: "version_conflict" });
      }
      if (isForeignKeyViolation(error)) {
        const missing = await findMissingMedia(
          collectionIdOf(id),
          changes.draft,
          changes.published,
        );
        if (missing) return err(missing);
      }
      throw error;
    }
  }

  /**
   * コンテンツが使っている画像を記録する文。同じ `batch` の中で、全ロケールの下書きと公開中の中身から集める。
   * アプリで先に読んで集めると、読んだあとにほかのロケールが保存されたとき、古い中身で書いてしまう
   * （版はロケールごとなので、楽観ロックでは防げない）。画像の見分け方は core の `collectMediaIds` とそろえる。
   * 消したフィールドの値は記録しない（ADR 0026）。その画像はもう削除されていることがあり、記録すると外部キーに反して保存できない
   */
  function insertMediaUsages(contentId: string) {
    const { draftData, publishedData, contentId: owner } = contentLocales;
    const mediaIdsIn = (data: typeof draftData | typeof publishedData) =>
      sql`SELECT ${owner}, field.key, json_extract(field.value, '$.mediaId') FROM ${contentLocales}, json_each(${data}) AS field WHERE ${owner} = ${contentId} AND field.type = 'object' AND field.key IN (${selectCurrentFieldIds(collectionIdOf(contentId))})`;
    // UNION は重なりを取り除くので、下書きと公開中や、複数のロケールの同じフィールドで同じ画像を使っていても 1 組になる
    return db
      .insert(mediaUsages)
      .select(sql`${mediaIdsIn(draftData)} UNION ${mediaIdsIn(publishedData)}`);
  }

  // SQLite はどの外部キーの違反かを教えないので、失敗したあとに参照先があるかを引き直して原因を調べる。
  // 編集者がいないのは予想できない障害なので、下の 2 つに当たらなければ例外のまま投げる

  async function collectionExists(id: string): Promise<boolean> {
    const row = await db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.id, id))
      .get();
    return row !== undefined;
  }

  /** 今あるフィールドの画像のうち、メディア一覧にないものがあれば、その失敗を返す */
  async function findMissingMedia(
    collectionId: SQL,
    ...data: (ContentData | null)[]
  ) {
    const fields = await db.all<{ id: string }>(
      selectCurrentFieldIds(collectionId),
    );
    const fieldIds = new Set(fields.map(({ id }) => id));
    const mediaIds = collectMediaIds(
      ...data.map((values) =>
        Object.fromEntries(
          Object.entries(values ?? {}).filter(([id]) => fieldIds.has(id)),
        ),
      ),
    );
    const found = await Promise.all(
      chunk(mediaIds, MEDIA_IDS_PER_STATEMENT).map((ids) =>
        db.select({ id: media.id }).from(media).where(inArray(media.id, ids)),
      ),
    );
    const existing = new Set(found.flat().map((row) => row.id));
    const missing = mediaIds.filter((id) => !existing.has(id));
    return missing.length > 0
      ? ({ code: "media_not_found", details: { mediaIds: missing } } as const)
      : null;
  }
}

const isLocaleOf = (contentId: string, locale: string) =>
  and(
    eq(contentLocales.contentId, contentId),
    eq(contentLocales.locale, locale),
  );

/** 記事のコレクションの ID を選ぶ式 */
const collectionIdOf = (contentId: string) =>
  sql`(SELECT ${contents.collectionId} FROM ${contents} WHERE ${contents.id} = ${contentId})`;

/** 一覧の絞り込みの条件。状態は 2 つの JSON の列の有無で決まる（ADR 0014）。`published` は下書きがあるものも含む */
function statusCondition(status: ContentStatus): SQL | undefined {
  const { draftData, publishedData } = contentLocales;
  switch (status) {
    case "draft":
      return isNull(publishedData);
    case "published":
      return isNotNull(publishedData);
    case "published_with_draft":
      return and(isNotNull(publishedData), isNotNull(draftData));
    default:
      return status satisfies never;
  }
}

/**
 * 中身から省く項目の JSON のパス。項目ごとにパラメータを使うと D1 の上限（1 つの文に 100 個）を超えうるので、
 * 1 つの JSON の配列にして `source` で結合し、位置で取り出す。文の長さの上限（100 KB）には、2,000 項目ほどまで収まる
 */
function omittedPaths(fieldIds: readonly string[]) {
  const paths = JSON.stringify(fieldIds.map((id) => `$."${id}"`));
  return {
    source: sql`(SELECT ${paths} AS paths) AS omitted`,
    at: fieldIds.map((_, index) => sql.raw(`omitted.paths->>${index}`)),
  };
}

/** JSON の列から、項目を除いて読む式。ほかの項目は、保存した JSON の文字のまま変わらない。列が NULL なら NULL になる */
function withoutFields(
  column: typeof contentLocales.draftData | typeof contentLocales.publishedData,
  { at }: ReturnType<typeof omittedPaths>,
): SQL {
  return chunk(at, PATHS_PER_CALL)
    .reduce(
      (data, paths) => sql`json_remove(${data}, ${sql.join(paths, sql`, `)})`,
      sql`${column}`,
    )
    .mapWith(column);
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}

type Row = Pick<
  typeof contents.$inferSelect,
  "id" | "collectionId" | "slug" | "createdAt" | "createdBy"
> &
  Omit<typeof contentLocales.$inferSelect, "contentId">;

function toContent(row: Row): Content {
  const parseData = (data: unknown) =>
    data === null ? null : parseStoredContentData(data, row);
  return {
    id: row.id,
    collectionId: row.collectionId,
    slug: row.slug,
    createdAt: parseInstant(row.createdAt),
    createdBy: row.createdBy,
    locale: row.locale,
    draft: parseData(row.draftData),
    published: parseData(row.publishedData),
    version: row.version,
    updatedAt: parseInstant(row.updatedAt),
    updatedBy: row.updatedBy,
    publishedAt:
      row.publishedAt === null ? null : parseInstant(row.publishedAt),
    revisedAt: row.revisedAt === null ? null : parseInstant(row.revisedAt),
  };
}
