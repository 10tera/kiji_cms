import type { PublicRepositories, Repositories } from "../repositories";
import type { Auth } from "./auth";
import type { Clock } from "./clock";
import type { ResponseCache } from "./response-cache";
import type { Storage } from "./storage";

export type { Auth, AuthIdentity } from "./auth";
export type { Clock } from "./clock";
export type { ResponseCache } from "./response-cache";
export type { Storage, StoredObject } from "./storage";

/**
 * 環境ごとの差分をまとめたもの。Worker（や将来の Node サーバー）のエントリポイントで、
 * リクエストごとに組み立てて `createAdminApp` に渡す（ADR 0007）。公開 API には `PublicAdapters` を渡す。
 */
export interface Adapters {
  repositories: Repositories;
  storage: Storage;
  cache: ResponseCache;
  auth: Auth;
  clock: Clock;
}

/**
 * 公開 API（`createPublicApp`）に渡すアダプタ。リポジトリが読み取りだけの `PublicRepositories` になる（ADR 0013）
 */
export interface PublicAdapters extends Omit<Adapters, "repositories"> {
  repositories: PublicRepositories;
}
