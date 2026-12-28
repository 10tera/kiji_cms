import type { Clock } from "../domain/adapters";
import {
  type Collection,
  type CollectionDeletion,
  type CollectionUpdate,
  findDeletedFieldIds,
  findFieldTypeChanges,
  findRetiredFieldIds,
  type NewCollection,
} from "../domain/collection";
import type { Editor } from "../domain/editor";
import { can } from "../domain/permissions";
import type {
  Repositories,
  SchemaChangeRejection,
} from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
import { createSchemaChangeCheck } from "../domain/schema-change";
import { createUuidV7 } from "../domain/uuid-v7";

// コレクションの管理用のサービス（ADR 0013・0015）。どの操作も最初に `can()` を呼び、許されていなければ `forbidden` を返す（ADR 0020）

/** すべてのコレクションを、作った順に返す */
export async function listCollections(
  { repositories }: { repositories: Repositories },
  editor: Editor,
): Promise<Result<Collection[], ServiceError<"forbidden">>> {
  if (!can(editor, "collection:read")) {
    return err({ code: "forbidden" });
  }
  return ok(await repositories.collections.list());
}

/** URL に使う名前で 1 つ引く */
export async function getCollection(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  name: string,
): Promise<Result<Collection, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "collection:read")) {
    return err({ code: "forbidden" });
  }
  const collection = await repositories.collections.findByName(name);
  return collection ? ok(collection) : err({ code: "not_found" });
}

/** 作る。入力は `newCollectionSchema` を通したものを渡す */
export async function createCollection(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  input: NewCollection,
): Promise<Result<Collection, ServiceError<"forbidden" | "name_taken">>> {
  if (!can(editor, "collection:create")) {
    return err({ code: "forbidden" });
  }
  const now = clock.now();
  const collection = {
    ...input,
    retiredFieldIds: [],
    id: createUuidV7(now),
    createdAt: now,
    updatedAt: now,
  };
  // 先に名前を引いて確かめると、同時に作られたときに見落とす。重なりは DB の一意制約で見つける
  const inserted = await repositories.collections.insert(collection);
  if (!inserted.ok) {
    return inserted;
  }
  // 作ったときの版は必ず 1（ADR 0014）
  return ok({ ...collection, version: 1 });
}

/**
 * 表示名・名前・フィールド定義を変える。入力は `collectionUpdateSchema` を通したものを渡す。
 * 名前で引いたものが、`id` のコレクションでなければ（名前が付け替えられていれば）`not_found` を返す。
 * フィールドの種類を変えようとしたときと、前に消したフィールドの ID を使おうとしたときは、入力の誤りとして
 * `invalid_request` を返す（ADR 0011 の論点 2・5）。公開中の記事が新しい条件を満たさなければ、
 * `schema_change_rejected` を返す（ADR 0033）
 */
export async function updateCollection(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  name: string,
  { id, version, ...changes }: CollectionUpdate,
): Promise<
  Result<
    Collection,
    | ServiceError<
        | "forbidden"
        | "not_found"
        | "version_conflict"
        | "name_taken"
        | "invalid_request"
      >
    | SchemaChangeRejection
  >
> {
  if (!can(editor, "collection:update")) {
    return err({ code: "forbidden" });
  }
  const current = await repositories.collections.findByName(name);
  if (current?.id !== id) {
    return err({ code: "not_found" });
  }
  // 省いた項目を今の値で埋め、種類も今の値と比べるので、編集者が見ていた版と違えば先に止める。
  // このあとで先に更新されたときは、リポジトリが同じ version_conflict を返す
  if (current.version !== version) {
    return err({ code: "version_conflict" });
  }
  const fields = changes.fields ?? current.fields;
  const issues = [
    ...findFieldTypeChanges(current.fields, fields).map((index) => ({
      path: ["fields", index, "type"],
      message: "The type of an existing field cannot be changed.",
    })),
    ...findRetiredFieldIds(current.retiredFieldIds, fields).map((index) => ({
      path: ["fields", index, "id"],
      message: "The ID of a deleted field cannot be reused.",
    })),
  ];
  if (issues.length > 0) {
    return err({ code: "invalid_request", details: { issues } });
  }
  const deletedFieldIds = findDeletedFieldIds(current.fields, fields);
  return repositories.collections.update(
    current.id,
    {
      name: changes.name ?? current.name,
      label: changes.label ?? current.label,
      fields,
      retiredFieldIds: [...current.retiredFieldIds, ...deletedFieldIds],
      deletesFields: deletedFieldIds.length > 0,
      check: createSchemaChangeCheck(current.fields, fields),
      updatedAt: clock.now(),
    },
    version,
  );
}

/**
 * 中身（コンテンツ）ごと消す（ADR 0011）。名前の入力による確認は画面で行う（ADR 0015）。
 * 名前で引いたものが、`id` のコレクションでなければ（名前が付け替えられていれば）`not_found` を返す
 */
export async function deleteCollection(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  name: string,
  { id }: CollectionDeletion,
): Promise<Result<void, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "collection:delete")) {
    return err({ code: "forbidden" });
  }
  const collection = await repositories.collections.findByName(name);
  if (collection?.id !== id) {
    return err({ code: "not_found" });
  }
  await repositories.collections.delete(id);
  return ok(undefined);
}
