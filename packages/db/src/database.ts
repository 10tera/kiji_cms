import type { BatchItem, BatchResponse } from "drizzle-orm/batch";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type * as schema from "./schema";

type Schema = typeof schema;

/**
 * DB（SQLite 系）へのアクセス。D1 と libSQL のどちらの Drizzle もこの形を満たす（ADR 0007）。
 * リポジトリの実装（このパッケージ）だけが使う。サービス（core）には渡さず、リポジトリの束にしてから渡す（ADR 0013）。
 *
 * - 対話的トランザクション（`db.transaction()`）は使わない。D1 が対応していないため
 * - 複数の書き込みをまとめて確定させたいときは `batch` を使う（途中で失敗したらすべて取り消される）
 * - `batch` にはクエリビルダー（`db.update()` など）で作った文を渡す。値を埋め込んだ生の SQL（`` db.run(sql`...`) ``）は、
 *   型の上では渡せるが、D1 版の Drizzle（0.45.2）では実行時に落ちる
 * - 読んだ結果で書き込みを変える処理は、条件付きの UPDATE による楽観ロックで行う
 */
export interface Database {
  readonly db: BaseSQLiteDatabase<"async", unknown, Schema>;
  batch<U extends BatchItem<"sqlite">, T extends Readonly<[U, ...U[]]>>(
    queries: T,
  ): Promise<BatchResponse<T>>;
}
