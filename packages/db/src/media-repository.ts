import {
  err,
  formatInstant,
  MAX_LISTED_USAGES,
  type Media,
  type MediaUsages,
  ok,
  parseInstant,
} from "@kiji/core";
import type { MediaRepository } from "@kiji/core/admin";
import { asc, count, countDistinct, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "./database";
import { isForeignKeyViolation } from "./foreign-key-violation";
import { collections, contents, media, mediaUsages } from "./schema";

/** メディアのリポジトリの Drizzle による実装（ADR 0011・0014） */
export function createMediaRepository(database: Database): MediaRepository {
  const { db } = database;

  async function listUsages(id: string): Promise<MediaUsages> {
    const [usages, totals] = await database.batch([
      db
        .select({
          contentId: contents.id,
          slug: contents.slug,
          collection: { name: collections.name, label: collections.label },
        })
        .from(contents)
        .innerJoin(collections, eq(collections.id, contents.collectionId))
        // 1 件の記事が複数のフィールドで使っていても、記事単位で 1 件にする（ADR 0026）
        .where(
          inArray(
            contents.id,
            db
              .select({ id: mediaUsages.contentId })
              .from(mediaUsages)
              .where(eq(mediaUsages.mediaId, id)),
          ),
        )
        .orderBy(asc(collections.name), asc(contents.id))
        .limit(MAX_LISTED_USAGES),
      db
        .select({ value: countDistinct(mediaUsages.contentId) })
        .from(mediaUsages)
        .where(eq(mediaUsages.mediaId, id)),
    ]);
    return { usages, usageCount: totals[0]?.value ?? 0 };
  }

  return {
    listUsages,

    async list({ limit, offset }) {
      // 2 つの読み取りの間に書き込みが入って件数が食い違わないように、1 つの batch で読む
      const [rows, totals] = await database.batch([
        db
          .select()
          .from(media)
          .orderBy(desc(media.createdAt), desc(media.id))
          .limit(limit)
          .offset(offset),
        db.select({ value: count() }).from(media),
      ]);
      return { media: rows.map(toMedia), totalCount: totals[0]?.value ?? 0 };
    },

    async findById(id) {
      const row = await db.select().from(media).where(eq(media.id, id)).get();
      return row ? toMedia(row) : null;
    },

    async insert(item) {
      await db
        .insert(media)
        .values({ ...item, createdAt: formatInstant(item.createdAt) });
    },

    async delete(id) {
      try {
        // 先に使用箇所を調べると、調べたあとで使われ始めたものを消してしまう。使われているかは DB の外部キーに任せる（ADR 0014）
        const row = await db
          .delete(media)
          .where(eq(media.id, id))
          .returning()
          .get();
        return row ? ok(toMedia(row)) : err({ code: "not_found" });
      } catch (error) {
        if (isForeignKeyViolation(error)) {
          return err({
            code: "media_in_use",
            details: await listUsages(id),
          });
        }
        throw error;
      }
    },
  };
}

function toMedia(row: typeof media.$inferSelect): Media {
  return { ...row, createdAt: parseInstant(row.createdAt) };
}
