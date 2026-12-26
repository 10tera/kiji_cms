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

// polyfill のファイルの URL。開発サーバーでは node_modules/.vite/deps/temporal-polyfill_global.js、
// 本番のビルドでは assets/global.esm-<hash>.js になるので、どちらにも当たるようにする
const POLYFILL_URL = /temporal-polyfill|global\.esm/;

// iOS Safari のように Temporal をネイティブに持たないブラウザを、ページのスクリプトより前に Temporal を消して作る。
// 起動時に polyfill が読み込まれ、画面が出て、グローバルの Temporal が使えることを確かめる（ADR 0005）
test("Temporal のないブラウザでは polyfill を読み込んでから画面を出す", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // @ts-expect-error -- ネイティブのないブラウザを再現するために、型の上では必ずある Temporal を消す
    delete globalThis.Temporal;
  });
  const polyfill = page.waitForRequest((request) =>
    POLYFILL_URL.test(request.url()),
  );
  await page.goto("/");

  await polyfill;
  await expect(
    page.getByRole("heading", { level: 1, name: "ダッシュボード" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => typeof Temporal.Now.instant === "function"),
  ).toBe(true);
});

test("ネイティブの Temporal があれば polyfill を読み込まない", async ({
  page,
}) => {
  const requested: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "ダッシュボード" }),
  ).toBeVisible();
  expect(requested.filter((url) => POLYFILL_URL.test(url))).toEqual([]);
});

test("polyfill を取れなかったら、真っ白にせず再読み込みを促す", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // @ts-expect-error -- ネイティブのないブラウザを再現するために、型の上では必ずある Temporal を消す
    delete globalThis.Temporal;
  });
  await page.route(POLYFILL_URL, (route) => route.abort());
  await page.goto("/");

  await expect(page.getByRole("alert")).toContainText(
    "管理画面を読み込めませんでした",
  );
  await expect(page.getByRole("button", { name: "再読み込み" })).toBeVisible();
});
