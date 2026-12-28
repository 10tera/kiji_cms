import { expect, type Page, test } from "@playwright/test";

// ルートと取得・書き込みがつながっていることを見る。管理 API の応答は差し替える（collections.spec.ts と同じ理由）
const MEGABYTE = 1_048_576;

const noop = () => {};

/** 設定の API。`sent` に、受け取った変更の本文がたまる */
async function serveSettings(page: Page, timeZone = "Asia/Tokyo") {
  const server = {
    settings: { timeZone, maxMediaSize: 10 * MEGABYTE },
    sent: [] as unknown[],
  };
  await page.route("**/api/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const changes = route.request().postDataJSON();
      server.sent.push(changes);
      server.settings = { ...server.settings, ...changes };
    }
    await route.fulfill({ json: server.settings });
  });
  return server;
}

const input = (page: Page) => page.getByLabel("画像 1 枚の上限（MB）");
const save = (page: Page) => page.getByRole("button", { name: "保存" }).click();

test("ヘッダーから設定を開き、画像の上限を変えられる。開き直すと最新の値になる", async ({
  page,
}) => {
  const server = await serveSettings(page);
  await page.route("**/api/api-keys", (route) =>
    route.fulfill({ json: { apiKeys: [] } }),
  );
  await page.goto("/settings/api-keys");
  const settingsLink = page.getByRole("link", { name: "設定" });
  const apiKeysLink = page.getByRole("link", { name: "API キー" });
  await expect(apiKeysLink).toHaveAttribute("aria-current", "page");
  await expect(settingsLink).not.toHaveAttribute("aria-current");

  await settingsLink.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(settingsLink).toHaveAttribute("aria-current", "page");
  await expect(input(page)).toHaveValue("10");
  await save(page);
  await expect(page.getByText("変更はありません")).toBeVisible();
  expect(server.sent).toEqual([]);

  await input(page).fill("20");
  await save(page);
  await expect(page.getByText("設定を保存しました")).toBeVisible();
  await expect(input(page)).toHaveValue("20");
  expect(server.sent).toEqual([{ maxMediaSize: 20 * MEGABYTE }]);

  // ほかの人が変えたあとに開き直す
  await apiKeysLink.click();
  await expect(page.getByText("API キーはまだありません")).toBeVisible();
  server.settings.maxMediaSize = 30 * MEGABYTE;
  await settingsLink.click();
  await expect(input(page)).toHaveValue("30");
});

test("保存に失敗したら、理由を出して入力を残す", async ({ page }) => {
  await serveSettings(page);
  await page.goto("/settings");
  await input(page).fill("20");
  await page.route("**/api/settings", (route) =>
    route.fulfill({
      status: 403,
      json: { error: { code: "forbidden", message: "x" } },
    }),
  );
  await save(page);
  await expect(page.getByRole("alert")).toContainText(
    "この操作をする権限がありません。",
  );
  await expect(input(page)).toHaveValue("20");
});

test("保存を送っている間に画面を離れたあとで失敗したら、移った先で伝える", async ({
  page,
}) => {
  await serveSettings(page);
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [] } }),
  );
  await page.goto("/settings");
  await input(page).fill("20");
  let fail = noop;
  const failing = new Promise<void>((resolve) => {
    fail = resolve;
  });
  await page.route("**/api/settings", async (route) => {
    await failing;
    await route.abort();
  });
  const sent = page.waitForRequest((request) => request.method() === "PATCH");
  await save(page);
  await sent;
  await page.getByRole("link", { name: "コレクション" }).click();
  await expect(page.getByText("コレクションはまだありません")).toBeVisible();
  fail();
  await expect(page.getByText("設定を保存できませんでした。")).toBeVisible();
});

test("読めなければ欄を出さず、もう一度読み込める", async ({ page }) => {
  await page.route("**/api/settings", (route) =>
    route.fulfill({
      status: 403,
      json: { error: { code: "forbidden", message: "x" } },
    }),
  );
  await page.goto("/settings");
  await expect(page.getByRole("alert")).toContainText(
    "この操作をする権限がありません。",
  );
  await expect(input(page)).toHaveCount(0);
  await serveSettings(page);
  await page.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(input(page)).toHaveValue("10");
});

test("ブラウザが CMS のタイムゾーンに対応していなくても、上限を変えられる", async ({
  page,
}) => {
  const server = await serveSettings(page, "Mars/Olympus");
  await page.goto("/settings");
  await input(page).fill("5");
  await save(page);
  await expect(page.getByText("設定を保存しました")).toBeVisible();
  expect(server.sent).toEqual([{ maxMediaSize: 5 * MEGABYTE }]);
});
