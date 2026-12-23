// workerd 上のテスト（*.workerd.test.ts）で `import { env } from "cloudflare:workers"` から使うバインディングの型。
// 中身は vitest.config.mts の adapter-cloudflare のプロジェクトで渡している。
// tsconfig の都合で本番のコードからも見えるが、アダプタはバインディングを引数で受け取るので、本番のコードでは `env` を使わない
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket;
  }
}
