import { expect, test } from "@playwright/test";

// 開発サーバーで、管理画面と管理 API がそれぞれ正しい側に届くことを確かめる最小のテスト。
// 「スキーマを定義する → 入稿する → 公開する → 公開 API で取る」の流れ（ADR 0019）は、その画面と API ができてから足す

test("ダッシュボードが表示される", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "ダッシュボード" }),
  ).toBeVisible();
});

test("ないページでは「ページが見つかりません」を表示する", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByText("ページが見つかりません")).toBeVisible();
});

// /api/* は SPA の index.html ではなく Worker（管理 API）が返す（wrangler.jsonc の run_worker_first）。
// ローカルの .dev.vars に KIJI_DEV_AUTH があれば認証を通って 404、なければ 401 になるので、
// どちらかであることと、SPA の HTML ではないことだけを見る
test("/api の下は SPA ではなく管理 API が返す", async ({ request }) => {
  const response = await request.get("/api/no-such-endpoint");
  expect([401, 404]).toContain(response.status());
  expect(response.headers()["content-type"] ?? "").not.toContain("text/html");
});
