/**
 * 管理用のリポジトリの束（ADR 0013）。サービスは DB に直接触れず、ここにあるリポジトリを通して読み書きする。
 * リポジトリはひとまとまりのデータ（集約）ごとに 1 つ作り、複数の書き込みは保存のメソッドの中で 1 回の `batch` にする。
 * 実装（Drizzle）は `packages/db` に置き、Worker などの入口で組み立てて `Adapters` に入れる。
 *
 * 集約ごとのリポジトリは、それを使う機能を作るときに足していく。
 */
// まだリポジトリが 1 つもないので空にしてある。最初のリポジトリを足したら、この行の lint の除外も外す
// oxlint-disable-next-line typescript/no-empty-object-type
export interface Repositories {}

/**
 * 公開 API 用のリポジトリの束（ADR 0013）。**読み取りのメソッドだけを持つ**（公開 API は読み取り専用。AGENTS.md の不変条件）。
 * 管理用の束を型の上で絞ったものではなく、実装も別に作る（`packages/db` の `createPublicRepositories`）。
 * public-worker に渡す束には、実行時にも書き込みのメソッドがない（R2 を `readOnlyStorage` で包むのと同じ考え方）。
 * 公開 API は `published`（と公開時刻を過ぎた `scheduled`）だけを返すので、その絞り込みもこの束のメソッドの中で行う。
 */
// まだリポジトリが 1 つもないので空にしてある。最初のリポジトリを足したら、この行の lint の除外も外す。
// 空のうちは管理用の束とも同じ形なので、型の上では `Adapters` を `PublicAdapters` に代入できてしまう。
// 最初のリポジトリを足したら、代入すると型エラーになることを `@ts-expect-error` などのテストで確かめる
// oxlint-disable-next-line typescript/no-empty-object-type
export interface PublicRepositories {}
