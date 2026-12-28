import { expect, type Page, test } from "@playwright/test";

// 描画の途中で想定外の例外が起きたときの表示を確かめる

const heading = (page: Page) =>
  page.getByRole("heading", { name: "画面を表示できませんでした" });

test("画面の描画に失敗したら、メニューを残して中身だけをエラーの表示にし、再読み込みで直せる", async ({
  page,
}) => {
  const logged: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      logged.push(message.text());
    }
  });
  // 形の違う応答で、描画の途中の例外を起こす
  let collections: unknown[] = [null];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections } }),
  );
  await page.route("**/api/settings", (route) =>
    route.fulfill({
      json: { timeZone: "Asia/Tokyo", maxMediaSize: 10_485_760 },
    }),
  );
  await page.route("**/api/media?**", (route) =>
    route.fulfill({ json: { media: [], totalCount: 0, page: 1, limit: 20 } }),
  );
  await page.goto("/collections");
  await expect(heading(page)).toBeVisible();
  // 例外の内容は画面に出さず、開発者ツールにだけ残す
  await expect(page.getByText("Cannot read properties")).toHaveCount(0);
  expect(logged.join("\n")).toContain("Cannot read properties");

  await page.getByRole("link", { name: "メディア" }).click();
  await expect(page.getByText("画像はまだありません")).toBeVisible();
  await expect(heading(page)).toHaveCount(0);

  await page.getByRole("link", { name: "コレクション" }).click();
  await expect(heading(page)).toBeVisible();
  collections = [];
  await page.getByRole("button", { name: "再読み込み" }).click();
  await expect(page.getByText("コレクションはまだありません")).toBeVisible();
});

test("メニューの描画に失敗したら、ページ全体をエラーの表示にする", async ({
  page,
}) => {
  // メニューは API の応答を使わないので、配信されたコードを書き換えて例外を起こす
  await page.route(/\/src\/routes\/__root\.tsx/, async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    const broken = code.replace(
      /children: "kiji"/,
      'children: (() => { throw new Error("x"); })()',
    );
    expect(broken).not.toBe(code);
    await route.fulfill({ response, body: broken });
  });
  await page.goto("/");
  await expect(heading(page)).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "再読み込み" })).toBeVisible();
});
