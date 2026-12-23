// `import { exports } from "cloudflare:workers"` の型（workerd 上のテストで使う）。
// wrangler types で生成する代わりに、エントリポイントだけを手で宣言する
import type * as mainModule from "./index";

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof mainModule;
    }
  }
}
