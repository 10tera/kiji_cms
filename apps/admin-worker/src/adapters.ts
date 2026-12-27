import {
  createAccessAuth,
  createD1Repositories,
  createR2Storage,
  withLocalDevAuth,
} from "@kiji/adapter-cloudflare";
import { noOpResponseCache, systemClock } from "@kiji/core";
import type { Adapters } from "@kiji/core/admin";

/** wrangler.jsonc のバインディングと vars、.dev.vars の値 */
export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** ローカル開発の .dev.vars と、E2E の開発サーバー（vite.config.ts）でだけ渡す（ADR 0009）。本番の設定には入れない */
  KIJI_DEV_AUTH?: string;
}

/** リクエストごとにアダプタを組み立てる（ADR 0007） */
export function createAdapters(env: Env): Adapters {
  return {
    repositories: createD1Repositories(env.DB),
    storage: createR2Storage(env.MEDIA),
    // 公開 API のキャッシュは後回しにしたので、管理 API でも何もしないキャッシュを渡す（TODO.md Phase 2）
    cache: noOpResponseCache,
    // createAccessAuth を直接渡さず、ローカル開発の判定を通す（ADR 0009）
    auth: withLocalDevAuth(
      createAccessAuth({
        teamDomain: env.ACCESS_TEAM_DOMAIN,
        audience: env.ACCESS_AUD,
      }),
      env.KIJI_DEV_AUTH,
    ),
    clock: systemClock,
  };
}
