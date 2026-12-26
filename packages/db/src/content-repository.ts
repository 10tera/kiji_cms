import {
  collectMediaIds,
  type Content,
  type ContentData,
  type ContentStatus,
  err,
  formatInstant,
  type NewContent,
  ok,
  parseInstant,
  storedContentDataSchema,
} from "@kiji/core";
import type { ContentRepository } from "@kiji/core/admin";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
} from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "./database";
import { isForeignKeyViolation } from "./foreign-key-violation";
import {
  collections,
  contentLocales,
  contents,
  media,
  mediaUsages,
} from "./schema";
import { isUniqueViolation } from "./unique-violation";

const SLUG_COLUMNS = "contents.collection_id, contents.slug";
// スラッグのない行をコレクションごとに 1 つに限る部分インデックス（contents_collection_object_unique）の列
const OBJECT_COLUMN = "contents.collection_id";

// D1 は 1 つの文に渡せるパラメータが 100 個まで。使用箇所は 1 行に 2 つ使うので、50 行ずつに分ける
const MEDIA_IDS_PER_STATEMENT = 50;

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

const orderColumns = {
  createdAt: contents.createdAt,
  updatedAt: contentLocales.updatedAt,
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
      const order = query.direction === "asc" ? asc : desc;
      // 2 つの読み取りの間に書き込みが入って件数が食い違わないように、1 つの batch で読む
      const [rows, totals] = await database.batch([
        db
          .select(columns)
          .from(contents)
          .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
          .where(where)
          // 日時が同じものの順が決まらないと、ページをまたいで重なったり抜けたりする
          .orderBy(order(orderColumns[query.orderBy]), order(contents.id))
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
      const mediaIds = collectMediaIds(content.draft);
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
          ...chunk(mediaIds).map((ids) =>
            db
              .insert(mediaUsages)
              .values(
                ids.map((mediaId) => ({ contentId: content.id, mediaId })),
              ),
          ),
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
          const missing = await findMissingReference(content, mediaIds);
          if (missing) return err(missing);
        }
        throw error;
      }
    },

    async delete(id) {
      // 中身と使用箇所は外部キーの ON DELETE CASCADE で一緒に消える（ADR 0014）。1 つの文なので batch は要らない
      await db.delete(contents).where(eq(contents.id, id));
    },
  };

  /**
   * 外部キーの違反の原因を調べる。SQLite はどの外部キーかを教えないので、参照先があるかを引き直す。
   * 編集者がいないのは予想できない障害なので、見つからなければ null を返して例外のまま投げさせる
   */
  async function findMissingReference(
    content: NewContent,
    mediaIds: readonly string[],
  ) {
    const collection = await db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.id, content.collectionId))
      .get();
    if (!collection) return { code: "not_found" } as const;

    const found = await Promise.all(
      chunk(mediaIds).map((ids) =>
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

/** 状態は 2 つの JSON の列の有無で決まる（ADR 0014） */
function statusCondition(status: ContentStatus): SQL | undefined {
  const { draftData, publishedData } = contentLocales;
  switch (status) {
    case "draft":
      return isNull(publishedData);
    case "published":
      return and(isNotNull(publishedData), isNull(draftData));
    case "published_with_draft":
      return and(isNotNull(publishedData), isNotNull(draftData));
    default:
      return status satisfies never;
  }
}

function chunk(ids: readonly string[]): string[][] {
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += MEDIA_IDS_PER_STATEMENT) {
    chunks.push(ids.slice(start, start + MEDIA_IDS_PER_STATEMENT));
  }
  return chunks;
}

type Row = Pick<
  typeof contents.$inferSelect,
  "id" | "collectionId" | "slug" | "createdAt" | "createdBy"
> &
  Omit<typeof contentLocales.$inferSelect, "contentId">;

function toContent(row: Row): Content {
  const parseData = (data: unknown): ContentData | null => {
    if (data === null) return null;
    // DB の中身が壊れていても、検証していない値をサービスに渡さない（ADR 0013）。壊れているのは予想できない障害なので例外にする
    const parsed = v.safeParse(storedContentDataSchema, data);
    if (!parsed.success) {
      throw new Error(
        `コンテンツの中身が壊れています: ${row.id}（${row.locale}）`,
        { cause: v.flatten(parsed.issues) },
      );
    }
    return parsed.output;
  };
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
