import { expect, type Page, test } from "@playwright/test";

// 操作を断られ、最新の内容を取り直している間に回線が切れたとき。管理 API の応答は差し替える（理由は collections.spec.ts）

const collection = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
};
const detail = {
  ...collection,
  retiredFieldIds: [],
  fields: [
    {
      id: "title",
      label: "タイトル",
      type: "text",
      required: false,
      description: "",
    },
  ],
};
const media = {
  id: "0194a000-0000-7000-8000-0000000000f1",
  filename: "海.jpg",
  contentType: "image/jpeg",
  width: 200,
  height: 100,
  key: "key",
  size: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  usages: [] as object[],
  usageCount: 0,
};
const usage = {
  contentId: "0194a000-0000-7000-8000-0000000000d1",
  slug: "hello",
  collection: { name: "blogs", label: "ブログ" },
};

/** `path` への書き込みを断り、そのあとの最初の取り直しの途中で回線を切る */
async function rejectAndDisconnect(
  page: Page,
  {
    path,
    refetchedPath,
    code,
    before,
    after,
  }: {
    path: string;
    refetchedPath: string;
    code: string;
    before: object;
    after: object;
  },
) {
  let isRejected = false;
  let isDisconnected = false;
  await page.route(
    ({ pathname }) => pathname === path || pathname === refetchedPath,
    async (route) => {
      if (route.request().method() !== "GET") {
        isRejected = true;
        await route.fulfill({
          status: code === "not_found" ? 404 : 409,
          json: { error: { code, message: "x", details: {} } },
        });
      } else if (isRejected && !isDisconnected) {
        isDisconnected = true;
        await page.context().setOffline(true);
        await route.abort("internetdisconnected");
      } else {
        await route.fulfill({ json: isRejected ? after : before });
      }
    },
  );
}

test("コレクションの更新が競合し、取り直しの途中で回線が切れても、理由を出す。つながったら最新の内容になる", async ({
  page,
}) => {
  await rejectAndDisconnect(page, {
    path: "/api/collections/blogs",
    refetchedPath: "/api/collections",
    code: "version_conflict",
    before: { collections: [collection] },
    after: { collections: [{ ...collection, label: "日記", version: 2 }] },
  });
  await page.goto("/collections");
  await page.getByRole("button", { name: "「ブログ」を編集" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("記事");
  await dialog.getByRole("button", { name: "保存" }).click();

  await expect(dialog.getByRole("alert")).toContainText(
    "ほかの人が先に更新しました。",
  );
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await page.context().setOffline(false);
  await expect(page.getByRole("row", { name: "日記 blogs" })).toBeVisible();
});

test("コレクションがすでに消えていて、取り直しの途中で回線が切れても、理由を出す。つながったら一覧から消える", async ({
  page,
}) => {
  await rejectAndDisconnect(page, {
    path: "/api/collections/blogs",
    refetchedPath: "/api/collections",
    code: "not_found",
    before: { collections: [collection] },
    after: { collections: [] },
  });
  await page.goto("/collections");
  await page.getByRole("button", { name: "「ブログ」を削除" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("textbox").fill("blogs");
  await dialog.getByRole("button", { name: "削除する" }).click();

  await expect(dialog.getByRole("alert")).toContainText(
    "見つかりませんでした。",
  );
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await page.context().setOffline(false);
  await expect(page.getByText("コレクションはまだありません")).toBeVisible();
});

test("フィールドの移動が競合し、取り直しの途中で回線が切れても、理由を出す。つながったら最新の内容になる", async ({
  page,
}) => {
  const [title] = detail.fields;
  const body = { ...title, id: "body", label: "本文" };
  await rejectAndDisconnect(page, {
    path: "/api/collections/blogs",
    refetchedPath: "/api/collections/blogs",
    code: "version_conflict",
    before: { ...detail, fields: [title, body] },
    after: {
      ...detail,
      version: 2,
      fields: [{ ...title, label: "題名" }, body],
    },
  });
  await page.goto("/collections/blogs/schema");
  await page.getByRole("button", { name: "「タイトル」を下へ移動" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "ほかの人が先に更新したため、移動しませんでした。",
  );
  await page.context().setOffline(false);
  await expect(page.getByRole("row", { name: "題名 title" })).toBeVisible();
});

test("画像が使われていて消せず、取り直しの途中で回線が切れても、理由を出す。つながったら使っているコンテンツを見せる", async ({
  page,
}) => {
  await page.route("**/api/media/*/file", (route) =>
    route.fulfill({ contentType: "image/jpeg", body: "" }),
  );
  await rejectAndDisconnect(page, {
    path: `/api/media/${media.id}`,
    refetchedPath: `/api/media/${media.id}`,
    code: "media_in_use",
    before: media,
    after: { ...media, usages: [usage], usageCount: 1 },
  });
  await page.goto(`/media/${media.id}`);
  await page.getByRole("button", { name: "削除" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "削除する" }).click();

  await expect(dialog.getByRole("alert")).toContainText(
    "コンテンツで使われているため、削除できません。",
  );
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await page.context().setOffline(false);
  await expect(page.getByRole("link", { name: "ブログ：hello" })).toBeVisible();
});
