import { defineConfig } from "vitest/config";

// Node 上で動く単体テストの設定。
// Workers ランタイム（workerd）上で動かすテストは、apps/* の Worker を作ったあとに
// @cloudflare/vitest-pool-workers で別のプロジェクトとして追加する（TODO.md 参照）。
export default defineConfig({
  test: {
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: [
      "**/node_modules/**",
      "**/.next/**",
      "**/.open-next/**",
      "**/dist/**",
    ],
    // パッケージの作り直し中はテストが 0 件になる時期があるため、0 件でも失敗にしない
    passWithNoTests: true,
  },
});
