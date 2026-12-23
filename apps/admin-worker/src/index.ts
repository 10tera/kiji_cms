import { createAdminApp } from "@kiji/api-admin";
import { createAdapters, type Env } from "./adapters";

// 管理画面のアセットは Workers Static Assets が返すので、ここに来るのは /api/* だけ（wrangler.jsonc の run_worker_first。/api も含む）
export default {
  fetch(request, env, ctx) {
    return createAdminApp(createAdapters(env)).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
