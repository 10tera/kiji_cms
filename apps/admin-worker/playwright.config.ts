import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// 管理画面の E2E（ADR 0019）。apps/admin-worker の開発サーバー（管理画面の SPA と管理 API の Worker を
// workerd の上で一緒に動かす。vite.config.ts を参照）に、本物のブラウザでつなぐ。
// ブラウザを使うので遅く、`pnpm verify` には入れずに CI の別のジョブで流す

// ふだんの開発サーバー（既定の 5173）と取り違えないように、E2E だけの番号にする。
// 番号はディレクトリの場所から決める。固定にすると、別の worktree で起動中のサーバーを使い回して、
// 別のコードをテストして通ってしまう
const PORT =
  20_000 +
  (createHash("sha256")
    .update(import.meta.dirname)
    .digest()
    .readUInt16BE(0) %
    10_000);
// 公開 API の Worker の番号（10000〜19999）。こちらも、OS が一時的に使う番号（Linux は 32768 から）を避ける
const PUBLIC_API_PORT = PORT - 10_000;
// ローカルの D1・R2 の置き場所。Playwright は、流し始めるたびにサーバーより先に test-results を空にするので、毎回まっさらになる
const STATE = resolve(import.meta.dirname, "test-results/state");
const isCI = Boolean(process.env.CI);

const serverOptions = {
  // 起動済みのサーバーは使い回さない。番号がまれに別の worktree と重なったときに、黙ってそちらをテストせず、
  // エラーで止まるようにする
  reuseExistingServer: false,
  // CI では毎回まっさらな状態から Vite の依存の事前変換と workerd の起動をするので、既定の 60 秒より長く待つ
  timeout: 120_000,
};

export default defineConfig({
  testDir: "e2e",
  // 公開 API の URL を scenario.spec.ts に渡す
  metadata: { publicApiUrl: `http://localhost:${PUBLIC_API_PORT}` },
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
  webServer: [
    {
      command: `wrangler d1 migrations apply DB --local --persist-to ${JSON.stringify(STATE)} && vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      env: { KIJI_E2E_STATE: STATE },
      ...serverOptions,
    },
    {
      // 同じ D1・R2 を読む公開 API。管理画面で公開したものが取れることを、scenario.spec.ts で確かめる
      command: `wrangler dev --port ${PUBLIC_API_PORT} --inspector-port 0 --persist-to ${JSON.stringify(STATE)}`,
      cwd: "../public-worker",
      // API キーがないので 401 が返る。Playwright は 401 でも起動したとみなす
      url: `http://localhost:${PUBLIC_API_PORT}/v1/ready`,
      ...serverOptions,
    },
  ],
});
