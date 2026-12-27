import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { mergeConfig, type Plugin } from "vite";
// packages/admin-ui の設定ファイルを相対パスで直接読み込む。開発用の設定を共有するためだけで、
// 管理画面のコードとして使うわけではないので、package.json の依存（@kiji/admin-ui）には書いていない
import adminUiConfig from "../../packages/admin-ui/vite.config";

// 本番のビルドはこの設定を使わない。管理画面は packages/admin-ui の `vite build` で静的ファイルにし（ADR 0008）、
// wrangler.jsonc の assets で配信する。この設定でビルドすると packages/admin-ui/dist に Worker のバンドルと
// 設定まで出力され、静的アセットとして公開されてしまうので、ビルドを始めたところで止める。
// （設定の関数の中で投げないのは、Knip などのツールが設定を読み込むだけでも失敗してしまうため）
const devOnly: Plugin = {
  name: "kiji:admin-worker-dev-only",
  apply: "build",
  buildStart() {
    throw new Error(
      "apps/admin-worker の vite.config.ts は開発用です。管理画面のビルドは `pnpm --filter @kiji/admin-worker build` で行ってください",
    );
  },
};

// E2E が使う、ローカルの D1・R2 の置き場所（playwright.config.ts が渡す）。ふだんの開発のデータと混ざらないように分ける
const e2eState = process.env.KIJI_E2E_STATE;

// 開発用の設定。管理画面 SPA（packages/admin-ui の Vite の開発サーバー）と、この Worker（管理 API）を
// workerd の上で一緒に動かす（docs/architecture.md の「開発環境」）。
// /api と /api/* は wrangler.jsonc の run_worker_first のとおり Worker に、それ以外は Vite に回る。
//
// @cloudflare/vite-plugin をここ（apps）に置くのは、Cloudflare 固有のものを apps と adapter-cloudflare に
// 閉じ込めるため（packages/admin-ui は Cloudflare に依存させない）。
export default mergeConfig(adminUiConfig, {
  plugins: [
    devOnly,
    cloudflare({
      configPath: resolve(import.meta.dirname, "wrangler.jsonc"),
      // ローカルの D1・R2 のデータは、リポジトリのルートの .wrangler/state に置き、public-worker の wrangler dev と
      // 共有する（管理画面で作った記事を公開 API で読めるように）。`pnpm db:migrate:local` もここに当てる
      persistState: {
        path: e2eState ?? resolve(import.meta.dirname, "../../.wrangler/state"),
      },
      // E2E では .dev.vars がなくても（CI など）、決まった編集者として管理 API を使えるようにする（ADR 0009）。
      // この設定は開発サーバー専用で、本番のビルドとデプロイには使われない
      ...(e2eState && { config: { vars: { KIJI_DEV_AUTH: "1" } } }),
    }),
  ],
});
