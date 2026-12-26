import { parseInstant } from "@kiji/core";
import type {
  PublicContentRepository,
  PublishedContent,
} from "@kiji/core/public";
import {
  and,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { contentOrder } from "./content-order";
import type { Database } from "./database";
import { contentLocales, contents, media } from "./schema";
import { parseStoredContentData } from "./stored-content-data";

const columns = {
  // 下書きの中身は、誤って返さないように読むこともしない
  id: contents.id,
  slug: contents.slug,
  createdAt: contents.createdAt,
  locale: contentLocales.locale,
  data: contentLocales.publishedData,
  updatedAt: contentLocales.updatedAt,
  publishedAt: contentLocales.publishedAt,
  revisedAt: contentLocales.revisedAt,
};

/** 公開 API 用の、公開中のコンテンツだけを読むリポジトリの Drizzle による実装（ADR 0011・0013・0014） */
export function createPublicContentRepository(
  database: Database,
): PublicContentRepository {
  const { db } = database;
  return {
    async findPublished(collectionId, slug, locale) {
      const where = and(
        published(collectionId, locale),
        slug === null ? isNull(contents.slug) : eq(contents.slug, slug),
      );
      const [rows, images] = await database.batch([
        selectContents(where),
        selectImages(selectIds(where), locale),
      ]);
      return toPublishedContents(rows, images)[0] ?? null;
    },

    async listPublished({ collectionId, locale, limit, offset, ...order }) {
      const where = published(collectionId, locale);
      const [rows, images, totals] = await database.batch([
        selectContents(where)
          .orderBy(...contentOrder(order))
          .limit(limit)
          .offset(offset),
        selectImages(
          selectIds(where)
            .orderBy(...contentOrder(order))
            .limit(limit)
            .offset(offset),
          locale,
        ),
        db
          .select({ value: count() })
          .from(contents)
          .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
          .where(where),
      ]);
      return {
        contents: toPublishedContents(rows, images),
        totalCount: totals[0]?.value ?? 0,
      };
    },
  };

  function selectContents(where: SQL | undefined) {
    return db
      .select(columns)
      .from(contents)
      .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
      .where(where);
  }

  function selectIds(where: SQL | undefined) {
    return db
      .select({ id: contents.id })
      .from(contents)
      .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
      .where(where);
  }

  /**
   * `contentIds` の記事が、公開中の中身で使っている画像。記事と別々に読むと、間に差し替えと画像の削除が入ったときに
   * 画像が見つからなくなるので、記事と同じ batch で読む。使用箇所（`media_usages`）は、フィールドを消すと一緒に消える。
   * フィールドの定義を先に読んだリクエストで画像が見つからなくならないように、中身の JSON から引く（ADR 0026）
   */
  function selectImages(contentIds: SQLWrapper, locale: string) {
    const { contentId, locale: ownLocale, publishedData } = contentLocales;
    return db
      .select({
        id: media.id,
        key: media.key,
        width: media.width,
        height: media.height,
      })
      .from(media)
      .where(
        inArray(
          media.id,
          sql`(SELECT json_extract(field.value, '$.mediaId') FROM ${contentLocales}, json_each(${publishedData}) AS field WHERE ${inArray(contentId, contentIds)} AND ${ownLocale} = ${locale} AND field.type = 'object')`,
        ),
      );
  }
}

/** そのロケールで公開中のものだけに絞る条件。公開 API の読み取りには必ず付ける（AGENTS.md の不変条件） */
function published(collectionId: string, locale: string) {
  return and(
    eq(contents.collectionId, collectionId),
    eq(contentLocales.locale, locale),
    isNotNull(contentLocales.publishedData),
  );
}

type Row = Pick<typeof contents.$inferSelect, "id" | "slug" | "createdAt"> &
  Pick<
    typeof contentLocales.$inferSelect,
    "locale" | "updatedAt" | "publishedAt" | "revisedAt"
  > & { data: unknown };
type ImageRow = Pick<
  typeof media.$inferSelect,
  "id" | "key" | "width" | "height"
>;

function toPublishedContents(
  rows: readonly Row[],
  imageRows: readonly ImageRow[],
): PublishedContent[] {
  const images = new Map(imageRows.map(({ id, ...image }) => [id, image]));
  return rows.map((row) => {
    if (row.publishedAt === null || row.revisedAt === null) {
      // CHECK 制約（content_locales_published_dates_check）で起きないはずの状態
      throw new Error(`公開中なのに公開日時がありません: ${row.id}`);
    }
    return {
      id: row.id,
      slug: row.slug,
      createdAt: parseInstant(row.createdAt),
      updatedAt: parseInstant(row.updatedAt),
      publishedAt: parseInstant(row.publishedAt),
      revisedAt: parseInstant(row.revisedAt),
      data: parseStoredContentData(row.data, row),
      images,
    };
  });
}
