import { expect, test } from "@playwright/test";

// 一覧の表示の中身はストーリーで、API は api-admin のテストで確かめるので、ここではルートと取得がつながっていることだけを見る。
// ローカルの D1 の中身や認証の設定によらないように、管理 API の応答は差し替える
test("ヘッダーのリンクからコレクションの一覧を開ける", async ({ page }) => {
  await page.route("**/api/collections", (route) =>
    route.fulfill({
      json: {
        collections: [
          {
            id: "0194a000-0000-7000-8000-0000000000c1",
            name: "blogs",
            label: "ブログ",
            kind: "list",
            version: 1,
            createdAt: "2026-12-24T00:00:00.000Z",
            updatedAt: "2026-12-24T00:00:00.000Z",
          },
        ],
      },
    }),
  );
  await page.goto("/");

  const link = page.getByRole("link", { name: "コレクション" });
  await link.click();

  await expect(page).toHaveURL(/\/collections$/);
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row", { name: "ブログ blogs リスト形式" }),
  ).toBeVisible();
});

test("コレクションを作ると、一覧に出る", async ({ page }) => {
  const collections: object[] = [];
  await page.route("**/api/collections", async (route) => {
    if (route.request().method() === "POST") {
      const created = {
        ...route.request().postDataJSON(),
        id: "0194a000-0000-7000-8000-0000000000c1",
        version: 1,
        createdAt: "2026-12-24T00:00:00.000Z",
        updatedAt: "2026-12-24T00:00:00.000Z",
      };
      collections.push(created);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    await route.fulfill({ json: { collections } });
  });
  await page.goto("/collections");
  await expect(page.getByText("コレクションはまだありません")).toBeVisible();

  await page.getByRole("button", { name: "コレクションを作成" }).click();
  await page.getByLabel("表示名").fill("ブログ");
  await page.getByLabel("名前", { exact: true }).fill("blogs");
  await page.getByRole("button", { name: "作成", exact: true }).click();

  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.getByRole("row", { name: "ブログ blogs リスト形式" }),
  ).toBeVisible();
});
