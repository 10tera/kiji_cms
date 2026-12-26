import type { Clock } from "../domain/adapters";
import type { Collection, NewCollection } from "../domain/collection";
import type { Editor } from "../domain/editor";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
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
