import { defineConfig, devices } from "@playwright/test";

// 管理画面の E2E（ADR 0019）。apps/admin-worker の開発サーバー（管理画面の SPA と管理 API の Worker を
// workerd の上で一緒に動かす。vite.config.ts を参照）に、本物のブラウザでつなぐ。
// ブラウザを使うので遅く、`pnpm verify` には入れずに CI の別のジョブで流す

// ふだんの開発サーバー（既定の 5173）と取り違えないように、E2E だけの番号にする
const PORT = 5180;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  // 1 本でも .only が残っていたら、CI では失敗にする（ほかのテストが流れないまま通らないように）
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // 失敗したテストを、もう一度流したときの記録から追えるようにする
    trace: "on-first-retry",
  },
  // まずは Chromium だけで流す。ほかのブラウザは、ブラウザごとの違いで困ったら足す
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // 手元では、起動済みの E2E 用のサーバーがあれば使い回す。CI では毎回起動する
    reuseExistingServer: !isCI,
    // CI では毎回まっさらな状態から Vite の依存の事前変換と workerd の起動をするので、既定の 60 秒より長く待つ
    timeout: 120_000,
  },
});
