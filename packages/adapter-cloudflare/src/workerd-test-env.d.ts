// workerd 上のテスト（*.workerd.test.ts）で `import { env } from "cloudflare:workers"` から使うバインディングの型。
// 中身は vitest.config.mts の adapter-cloudflare のプロジェクトで渡している。
// tsconfig の都合で本番のコードからも見えるが、アダプタはバインディングを引数で受け取るので、本番のコードでは `env` を使わない
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket;
    /** packages/db/migrations のマイグレーション。DB の制約のテストで applyD1Migrations に渡す */
    // `cloudflare:test` の D1Migration と同じ形。このファイルを import のないグローバルな宣言のままにするため、形を直接書く
    TEST_MIGRATIONS: { name: string; queries: string[] }[];
  }
}
