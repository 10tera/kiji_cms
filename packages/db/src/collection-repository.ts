import {
  type Collection,
  type CollectionChanges,
  err,
  formatInstant,
  ok,
  parseInstant,
  type Result,
  type ServiceError,
  storedFieldsSchema,
} from "@kiji/core";
import type { CollectionRepository } from "@kiji/core/admin";
import { and, asc, eq, inArray, notInArray, type SQL, sql } from "drizzle-orm";
import * as v from "valibot";
import { selectCurrentFieldIds } from "./current-field-ids";
import type { Database } from "./database";
import { collections, contents, mediaUsages } from "./schema";
import {
  findSchemaChangeConflicts,
  hasUncheckedConflict,
} from "./schema-change-conflicts";
import { storedValueError } from "./stored-value-error";
import { isUniqueViolation } from "./unique-violation";
import { isVersionConflictError } from "./version-conflict";

const NAME_COLUMN = "collections.name";

// 確かめている間に記事が変わったときに、確かめ直す回数の上限。続けて何度も重なることはまずない
const MAX_CHECK_ATTEMPTS = 5;

const retiredFieldIdsSchema = v.array(v.string());

/** コレクションのリポジトリの Drizzle による実装（ADR 0011・0013・0014） */
export function createCollectionRepository(
  database: Database,
): CollectionRepository {
  const { db } = database;
  return {
    async list() {
      // id は UUID v7 で作った時刻の順に並ぶので、作った日時が同じものも作った順になる
      const rows = await db
        .select()
        .from(collections)
        .orderBy(asc(collections.createdAt), asc(collections.id));
      return rows.map(toCollection);
    },

    async findByName(name) {
      const row = await db
        .select()
        .from(collections)
        .where(eq(collections.name, name))
        .get();
      return row ? toCollection(row) : null;
    },

    async insert(collection) {
      try {
        await db.insert(collections).values({
          id: collection.id,
          name: collection.name,
          label: collection.label,
          kind: collection.kind,
          fields: collection.fields,
          retiredFieldIds: collection.retiredFieldIds,
          // 作ったときの版は 1（ADR 0014）。呼ぶ側に決めさせない
          version: 1,
          createdAt: formatInstant(collection.createdAt),
          updatedAt: formatInstant(collection.updatedAt),
        });
        return ok(undefined);
      } catch (error) {
        if (isUniqueViolation(error, NAME_COLUMN)) {
          return err({ code: "name_taken" });
        }
        throw error;
      }
    },

    async update(id, changes, readVersion) {
      const { check } = changes;
      if (!check) {
        return write(id, changes, readVersion);
      }
      for (let attempt = 0; attempt < MAX_CHECK_ATTEMPTS; attempt++) {
        const found = await findSchemaChangeConflicts(database, id, check);
        if (!found) continue;
        const { conflicts, clearedKeys } = found;
        if (conflicts.contentCount > 0) {
          return err({ code: "schema_change_rejected", details: conflicts });
        }
        const written = await write(
          id,
          changes,
          readVersion,
          hasUncheckedConflict(id, check, clearedKeys),
        );
        if (written.ok || written.error.code !== "version_conflict") {
          return written;
        }
        // 版が読んだときのままなら、弾いたのはほかの人の更新ではなく、確かめたあとで公開された記事。確かめ直す
        const version = await currentVersion(id);
        if (version === undefined) {
          return err({ code: "not_found" });
        }
        if (version !== readVersion) {
          return written;
        }
      }
      return err({ code: "version_conflict" });
    },

    async delete(id) {
      // コンテンツは外部キーの ON DELETE CASCADE で一緒に消える（ADR 0011・0014）。1 つの文なので batch は要らない
      await db.delete(collections).where(eq(collections.id, id));
    },
  };

  /** 定義を書き換える。`isBlocked` を渡すと、書き換えるときにそれが真なら、何も変えずに `version_conflict` を返す */
  async function write(
    id: string,
    changes: CollectionChanges,
    readVersion: number,
    isBlocked?: SQL,
  ): Promise<
    Result<
      Collection,
      ServiceError<"version_conflict" | "name_taken" | "not_found">
    >
  > {
    try {
      // WHERE に「version = 読んだ版」を付けない。付けると、食い違ったときに 0 行の更新になってトリガーが動かず、
      // 競合と「消されていた」を見分けられない。版は「読んだ版 + 1」にし、食い違いはトリガーが弾く（ADR 0014）
      const update = db
        .update(collections)
        .set({
          name: changes.name,
          label: changes.label,
          fields: changes.fields,
          retiredFieldIds: changes.retiredFieldIds,
          // `isBlocked` のときは、トリガーが必ず弾く版にして取り消す
          version: isBlocked
            ? sql`CASE WHEN ${isBlocked} THEN 0 ELSE ${readVersion + 1} END`
            : readVersion + 1,
          updatedAt: formatInstant(changes.updatedAt),
        })
        .where(eq(collections.id, id))
        .returning();
      const [[row]] = changes.deletesFields
        ? await database.batch([update, deleteUsagesOfMissingFields(id)])
        : [await update];
      return row ? ok(toCollection(row)) : err({ code: "not_found" });
    } catch (error) {
      if (isVersionConflictError(error)) {
        return err({ code: "version_conflict" });
      }
      if (isUniqueViolation(error, NAME_COLUMN)) {
        return err({ code: "name_taken" });
      }
      throw error;
    }
  }

  async function currentVersion(id: string): Promise<number | undefined> {
    const row = await db
      .select({ version: collections.version })
      .from(collections)
      .where(eq(collections.id, id))
      .get();
    return row?.version;
  }

  /**
   * コレクションの全記事から、今の定義にないフィールドの画像の使用箇所を消す文（ADR 0026）。`batch` の中で、定義の更新の
   * あとに置く。記事の JSON は読まず、書き換えもしない
   */
  function deleteUsagesOfMissingFields(collectionId: string) {
    return db
      .delete(mediaUsages)
      .where(
        and(
          inArray(
            mediaUsages.contentId,
            db
              .select({ id: contents.id })
              .from(contents)
              .where(eq(contents.collectionId, collectionId)),
          ),
          notInArray(
            mediaUsages.fieldId,
            sql`(${selectCurrentFieldIds(sql`${collectionId}`)})`,
          ),
        ),
      );
  }
}

function toCollection(row: typeof collections.$inferSelect): Collection {
  // DB の中身が壊れていても、検証していない値をサービスに渡さない（ADR 0013）。壊れているのは予想できない障害なので例外にする
  const fields = v.safeParse(storedFieldsSchema, row.fields);
  if (!fields.success) {
    throw storedValueError(
      `コレクションのフィールド定義が壊れています: ${row.name}`,
      fields.issues,
    );
  }
  const retiredFieldIds = v.safeParse(
    retiredFieldIdsSchema,
    row.retiredFieldIds,
  );
  if (!retiredFieldIds.success) {
    throw storedValueError(
      `コレクションの消したフィールドの ID が壊れています: ${row.name}`,
      retiredFieldIds.issues,
    );
  }
  return {
    id: row.id,
    name: row.name,
    label: row.label,
    kind: row.kind,
    fields: fields.output,
    retiredFieldIds: retiredFieldIds.output,
    version: row.version,
    createdAt: parseInstant(row.createdAt),
    updatedAt: parseInstant(row.updatedAt),
  };
}
