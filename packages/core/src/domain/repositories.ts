/**
 * リポジトリの束（ADR 0013）。サービスは DB に直接触れず、ここにあるリポジトリを通して読み書きする。
 * リポジトリはひとまとまりのデータ（集約）ごとに 1 つ作り、複数の書き込みは保存のメソッドの中で 1 回の `batch` にする。
 * 実装（Drizzle）は `packages/db` に置き、Worker などの入口で組み立てて `Adapters` に入れる。
 *
 * 集約ごとのリポジトリは、それを使う機能を作るときに足していく。
 */
// まだリポジトリが 1 つもないので空にしてある。最初のリポジトリを足したら、この行の lint の除外も外す
// oxlint-disable-next-line typescript/no-empty-object-type
export interface Repositories {}
