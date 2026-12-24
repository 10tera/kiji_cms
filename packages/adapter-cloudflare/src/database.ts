import type { Repositories } from "@kiji/core/admin";
import type { PublicRepositories } from "@kiji/core/public";
import {
  createPublicRepositories,
  createRepositories,
  type Database,
} from "@kiji/db";
import * as schema from "@kiji/db/schema";
import { drizzle } from "drizzle-orm/d1";

/**
 * D1 のバインディングから `Database` を作る（ADR 0007）。リポジトリの実装（`@kiji/db`）に渡すためのもので、
 * サービスには直接渡さない（ADR 0013）。
 * 戻り値の型を `Database` にしてあるので、drizzle-orm を上げて D1 版の型が合わなくなったら、ここで型エラーになる。
 *
 * D1 版の Drizzle（0.45.2）の `batch` は、値を埋め込んだ生の SQL（`` db.run(sql`...`) ``）を渡すと落ちる
 * （生の SQL には D1 の文（`stmt`）が作られないため）。`batch` にはクエリビルダーで作った文を渡す。
 */
export function createD1Database(d1: D1Database): Database {
  const db = drizzle(d1, { schema });
  return {
    db,
    // D1 の batch は、渡した文をまとめて 1 つのトランザクションで実行する
    batch: (queries) => db.batch(queries),
  };
}

/** D1 のバインディングから、`Adapters` に入れるリポジトリの束を作る（ADR 0013） */
export function createD1Repositories(d1: D1Database): Repositories {
  return createRepositories(createD1Database(d1));
}

/** D1 のバインディングから、公開 API の `PublicAdapters` に入れる読み取りだけのリポジトリの束を作る（ADR 0013） */
export function createD1PublicRepositories(d1: D1Database): PublicRepositories {
  return createPublicRepositories(createD1Database(d1));
}
