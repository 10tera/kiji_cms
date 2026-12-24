import {
  createD1Repositories,
  createR2Storage,
} from "@kiji/adapter-cloudflare";
import {
  type Adapters,
  noEditorAuth,
  noOpResponseCache,
  readOnlyStorage,
  systemClock,
} from "@kiji/core";

/** wrangler.jsonc のバインディング */
export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
}

/** リクエストごとにアダプタを組み立てる（ADR 0007） */
export function createAdapters(env: Env): Adapters {
  return {
    repositories: createD1Repositories(env.DB),
    // 公開 API は読み取り専用（AGENTS.md の不変条件）。R2 のバインディングは書き込みもできるので、コードで塞ぐ
    storage: readOnlyStorage(createR2Storage(env.MEDIA)),
    // キャッシュの持ち方は後回しにした（TODO.md Phase 2「公開 API のスケール対策」）
    cache: noOpResponseCache,
    // 公開 API は編集者のログインを扱わない
    auth: noEditorAuth,
    clock: systemClock,
  };
}
