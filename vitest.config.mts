// ルートの package.json は "type": "module" ではないので、
// ESM 専用の @cloudflare/vitest-plugin を読み込めるように .mts にしている

import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Workers ランタイム（workerd）上で動かすテストのファイル名。Node 上のテストとはファイル名で分ける
const WORKERD_TEST = "**/*.workerd.test.ts";

// DB を使うテストを D1 でも流すために、本番と同じマイグレーションを Node の側で読み、workerd のテストに渡す（ADR 0019）。
// テストの側で applyD1Migrations(env.DB, env.TEST_MIGRATIONS) を呼んで当てる
const migrations = await readD1Migrations("./packages/db/migrations");

/**
 * apps/* の Worker を、その Worker の wrangler.jsonc の設定（compatibility_date・バインディング）のまま workerd で動かすプロジェクト。
 * D1・R2 は Miniflare のローカル版になり、テストごとに分けられる
 */
function workerdProject(app: string, bindings: Record<string, unknown> = {}) {
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: `./apps/${app}/wrangler.jsonc` },
        miniflare: { bindings },
      }),
    ],
    test: {
      name: `${app} (workerd)`,
      include: [`apps/${app}/src/${WORKERD_TEST}`],
    },
  };
}

/**
 * packages/adapter-cloudflare を workerd で動かすプロジェクト。wrangler.jsonc を持たないパッケージなので、
 * バインディングと compatibility_date を Miniflare のオプションで渡す（apps/* の wrangler.jsonc とそろえる）
 */
const adapterCloudflareProject = {
  plugins: [
    cloudflareTest({
      miniflare: {
        // apps/*/wrangler.jsonc の compatibility_date を上げたら、ここも合わせる
        compatibilityDate: "2026-12-01",
        d1Databases: ["DB"],
        r2Buckets: ["MEDIA"],
        bindings: { TEST_MIGRATIONS: migrations },
      },
    }),
  ],
  test: {
    name: "adapter-cloudflare (workerd)",
    include: [`packages/adapter-cloudflare/src/${WORKERD_TEST}`],
  },
};

export default defineConfig({
  test: {
    projects: [
      {
        // 管理画面（packages/admin-ui）の `@/` のエイリアスを、その tsconfig.json の paths から解決する。
        // import する側のファイルに近い tsconfig.json を見るので、ほかのパッケージには影響しない
        resolve: { tsconfigPaths: true },
        test: {
          name: "node",
          include: ["**/*.test.ts", "**/*.test.tsx"],
          exclude: ["**/node_modules/**", "**/dist/**", WORKERD_TEST],
          // パッケージの作り直し中はテストが 0 件になる時期があるため、0 件でも失敗にしない
          passWithNoTests: true,
        },
      },
      // .dev.vars に書いた KIJI_DEV_AUTH でテストの結果が変わらないように、ローカル用の Auth のフラグをここで決める（ADR 0009）。
      // 認証を通ると管理 API が D1 の editors を引く（ADR 0025）ので、マイグレーションも渡す
      workerdProject("admin-worker", {
        KIJI_DEV_AUTH: "1",
        TEST_MIGRATIONS: migrations,
      }),
      workerdProject("public-worker"),
      adapterCloudflareProject,
    ],
  },
});
