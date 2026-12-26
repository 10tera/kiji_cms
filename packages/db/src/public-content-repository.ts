import { parseInstant } from "@kiji/core";
import type { PublicContentRepository } from "@kiji/core/public";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { Database } from "./database";
import { contentLocales, contents, media, mediaUsages } from "./schema";
import { parseStoredContentData } from "./stored-content-data";

/** 公開 API 用の、公開中のコンテンツだけを読むリポジトリの Drizzle による実装（ADR 0011・0013・0014） */
export function createPublicContentRepository(
  database: Database,
): PublicContentRepository {
  const { db } = database;
  return {
    async findPublished(collectionId, slug, locale) {
      const target = and(
        eq(contents.collectionId, collectionId),
        slug === null ? isNull(contents.slug) : eq(contents.slug, slug),
      );
      // 記事と画像を別々に読むと、間に差し替えと画像の削除が入ったときに画像が見つからなくなるので、1 つの batch で読む
      const [rows, images] = await database.batch([
        db
          .select({
            // 下書きの中身は、誤って返さないように読むこともしない
            id: contents.id,
            slug: contents.slug,
            createdAt: contents.createdAt,
            locale: contentLocales.locale,
            data: contentLocales.publishedData,
            updatedAt: contentLocales.updatedAt,
            publishedAt: contentLocales.publishedAt,
            revisedAt: contentLocales.revisedAt,
          })
          .from(contents)
          .innerJoin(contentLocales, eq(contentLocales.contentId, contents.id))
          .where(
            and(
              target,
              eq(contentLocales.locale, locale),
              isNotNull(contentLocales.publishedData),
            ),
          ),
        // 使用箇所には下書きやほかのロケールの画像も入っている。どれを出すかは公開中の中身で決まる
        db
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
              db
                .select({ id: mediaUsages.mediaId })
                .from(mediaUsages)
                .innerJoin(contents, eq(contents.id, mediaUsages.contentId))
                .where(target),
            ),
          ),
      ]);
      const [row] = rows;
      if (!row) return null;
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
        images: new Map(images.map(({ id, ...image }) => [id, image])),
      };
    },
  };
}
