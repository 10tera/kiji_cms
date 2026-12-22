import type { Auth } from "./auth";
import type { Clock } from "./clock";
import type { Database } from "./database";
import type { ResponseCache } from "./response-cache";
import type { Storage } from "./storage";

export type { Auth, Editor } from "./auth";
export type { Clock } from "./clock";
export type { Database } from "./database";
export type { ResponseCache } from "./response-cache";
export type { Storage, StoredObject } from "./storage";

/**
 * 環境ごとの差分をまとめたもの。Worker（や将来の Node サーバー）のエントリポイントで、
 * リクエストごとに組み立てて `createAdminApp`・`createPublicApp` に渡す（ADR 0007）。
 */
export interface Adapters {
  database: Database;
  storage: Storage;
  cache: ResponseCache;
  auth: Auth;
  clock: Clock;
}
