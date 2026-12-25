import type { Editor } from "./editor";

/**
 * 管理用のリポジトリの束（ADR 0013）。サービスは DB に直接触れず、ここにあるリポジトリを通して読み書きする。
 * リポジトリはひとまとまりのデータ（集約）ごとに 1 つ作り、複数の書き込みは保存のメソッドの中で 1 回の `batch` にする。
 * 実装（Drizzle）は `packages/db` に置き、Worker などの入口で組み立てて `Adapters` に入れる。
 *
 * 集約ごとのリポジトリは、それを使う機能を作るときに足していく。
 */
export interface Repositories {
  editors: EditorRepository;
}

/** 編集者のリポジトリ（ADR 0025） */
export interface EditorRepository {
  /** 認証基盤での ID で引く。いなければ null */
  findByAuthId(authId: string): Promise<Editor | null>;
  /**
   * 登録する。同じ `authId` の編集者がすでにいれば何もしない（同じ人の初めてのリクエストが同時に来て、片方が先に登録した
   * ときに失敗にしないため）。登録されたかどうかは返さないので、呼んだあとで `findByAuthId` で引き直す
   */
  insertIfAbsent(editor: Editor): Promise<void>;
  /** メールアドレスを変える */
  updateEmail(id: string, email: string): Promise<void>;
}

/**
 * 公開 API 用のリポジトリの束（ADR 0013）。**読み取りのメソッドだけを持つ**（公開 API は読み取り専用。AGENTS.md の不変条件）。
 * 管理用の束を型の上で絞ったものではなく、実装も別に作る（`packages/db` の `createPublicRepositories`）。
 * public-worker に渡す束には、実行時にも書き込みのメソッドがない（R2 を `readOnlyStorage` で包むのと同じ考え方）。
 * 公開 API は `published`（と公開時刻を過ぎた `scheduled`）だけを返すので、その絞り込みもこの束のメソッドの中で行う。
 */
// まだリポジトリが 1 つもないので空にしてある。最初のリポジトリを足したら、この行の lint の除外も外す。
// 管理用の束が書き込みのメソッドを持つので、公開用の束（`PublicAdapters`）を管理 API に渡すと型エラーになる
// （adapters/index.test.ts）。逆向き（管理用の束を公開 API に渡す）は、型の上では防げないので、入口で別に組み立てる
// oxlint-disable-next-line typescript/no-empty-object-type
export interface PublicRepositories {}
