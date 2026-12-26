// `import { exports, env } from "cloudflare:workers"` の型（workerd 上のテストで使う）。
// wrangler types で生成する代わりに、エントリポイントと env を手で宣言する
import type { Env as WorkerEnv } from "./adapters";
import type * as mainModule from "./index";

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof mainModule;
    }
    // 本番のコードはバインディングを fetch の引数で受け取るので、env を使うのはテストだけ
    interface Env extends WorkerEnv {}
  }
}
