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

test("一覧を読み込み終える前に作り終えても、作ったコレクションを一覧に出す", async ({
  page,
}) => {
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
    // 作る前に始まった取得には、作る前の内容（0 件）を、作り終えたあとに返す
    const before = [...collections];
    if (before.length === 0) {
      await page.getByRole("dialog").waitFor();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
    }
    await route.fulfill({ json: { collections: before } });
  });
  await page.goto("/collections");
  await page.getByRole("button", { name: "コレクションを作成" }).click();
  await page.getByLabel("表示名").fill("ブログ");
  await page.getByLabel("名前", { exact: true }).fill("blogs");
  await page.getByRole("button", { name: "作成", exact: true }).click();

  await expect(
    page.getByRole("row", { name: "ブログ blogs リスト形式" }),
  ).toBeVisible();
  // 差し替えの処理が残ったままテストが終わると、失敗になる
  await page.unrouteAll({ behavior: "wait" });
});

test("コレクションの名前を変えると、変えたものだけを送り、一覧に出る", async ({
  page,
}) => {
  let collection = {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    version: 1,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  await page.route("**/api/collections/blogs", async (route) => {
    expect(route.request().method()).toBe("PATCH");
    expect(route.request().postDataJSON()).toEqual({
      id: "0194a000-0000-7000-8000-0000000000c1",
      version: 1,
      name: "posts",
    });
    collection = { ...collection, name: "posts", version: 2 };
    await route.fulfill({ json: { ...collection, fields: [] } });
  });
  await page.goto("/collections");

  await page.getByRole("button", { name: "「ブログ」を編集" }).click();
  await page.getByLabel("名前", { exact: true }).fill("posts");
  await page.getByRole("button", { name: "保存" }).click();

  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.getByRole("row", { name: "ブログ posts リスト形式" }),
  ).toBeVisible();
});

// 楽観ロックの版は、編集を始めたときのものを送り続ける。一覧の取り直しに合わせて差し替えると、ほかの人の更新に気づかずに
// 上書きしてしまう
test("ほかの人が先に更新していたら、開き直して最新の内容から編集できる", async ({
  page,
}) => {
  let collection = {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    version: 1,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  const sentVersions: number[] = [];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  await page.route("**/api/collections/blogs", async (route) => {
    const changes = route.request().postDataJSON();
    sentVersions.push(changes.version);
    if (changes.version !== collection.version) {
      await route.fulfill({
        status: 409,
        json: {
          error: { code: "version_conflict", message: "x", details: {} },
        },
      });
      return;
    }
    collection = {
      ...collection,
      ...changes,
      version: collection.version + 1,
    };
    await route.fulfill({ json: { ...collection, fields: [] } });
  });
  await page.goto("/collections");
  await page.getByRole("button", { name: "「ブログ」を編集" }).click();
  // 編集を始めたあとで、ほかの人が更新した
  collection = { ...collection, label: "ほかの人のブログ", version: 2 };

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("日記");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "ほかの人が先に更新しました。",
  );
  // このとき一覧はもう取り直してあるが、開いたままもう一度保存しても上書きしない
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect.poll(() => sentVersions).toEqual([1, 1]);
  await expect(dialog.getByRole("alert")).toBeVisible();

  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await page
    .getByRole("button", { name: "「ほかの人のブログ」を編集" })
    .click();
  await expect(dialog.getByLabel("表示名")).toHaveValue("ほかの人のブログ");
  await dialog.getByLabel("表示名").fill("日記");
  await dialog.getByRole("button", { name: "保存" }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("row", { name: "日記 blogs リスト形式" }),
  ).toBeVisible();
  expect(sentVersions).toEqual([1, 1, 2]);
});

test("一覧の取り直しが終わらなくても、続けて編集すると保存した内容から始まる", async ({
  page,
}) => {
  const collection = {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    version: 1,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  let updated = false;
  await page.route("**/api/collections", async (route) => {
    // 保存したあとの取り直しには応答しない
    if (!updated) {
      await route.fulfill({ json: { collections: [collection] } });
    }
  });
  await page.route("**/api/collections/blogs", async (route) => {
    updated = true;
    await route.fulfill({
      json: { ...collection, name: "posts", version: 2, fields: [] },
    });
  });
  await page.goto("/collections");
  await page.getByRole("button", { name: "「ブログ」を編集" }).click();
  await page.getByLabel("名前", { exact: true }).fill("posts");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.getByRole("button", { name: "「ブログ」を編集" }).click();
  await expect(page.getByLabel("名前", { exact: true })).toHaveValue("posts");
});

test("名前を入力してコレクションを削除すると、取り直しが終わらなくても一覧から消える", async ({
  page,
}) => {
  const dates = {
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  const collections = [
    {
      id: "0194a000-0000-7000-8000-0000000000c1",
      name: "blogs",
      label: "ブログ",
      kind: "list",
      version: 1,
      ...dates,
    },
    {
      id: "0194a000-0000-7000-8000-0000000000c2",
      name: "about",
      label: "サイトの概要",
      kind: "object",
      version: 1,
      ...dates,
    },
  ];
  const deletions: string[] = [];
  await page.route("**/api/collections", async (route) => {
    // 削除したあとの取り直しには応答しない
    if (deletions.length === 0) {
      await route.fulfill({ json: { collections } });
    }
  });
  await page.route("**/api/collections/blogs?*", async (route) => {
    const url = new URL(route.request().url());
    deletions.push(`${route.request().method()} ${url.searchParams.get("id")}`);
    await route.fulfill({ status: 204 });
  });
  await page.goto("/collections");
  await page.getByRole("button", { name: "「ブログ」を削除" }).click();

  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(
    dialog.getByText("コレクションの名前と一致しません。"),
  ).toBeVisible();
  expect(deletions).toEqual([]);
  await dialog.getByRole("textbox").fill("blogs");
  await dialog.getByRole("button", { name: "削除する" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row", { name: /blogs/ })).toBeHidden();
  await expect(page.getByRole("row", { name: /about/ })).toBeVisible();
  expect(deletions).toEqual(["DELETE 0194a000-0000-7000-8000-0000000000c1"]);
  // 押したボタンは行ごと消えるので、見出しに移す
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeFocused();
});

test("ほかの人が先に消していたら、理由を出したまま一覧を取り直す", async ({
  page,
}) => {
  let collections = [
    {
      id: "0194a000-0000-7000-8000-0000000000c1",
      name: "blogs",
      label: "ブログ",
      kind: "list",
      version: 1,
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
  ];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections } }),
  );
  await page.route("**/api/collections/blogs?*", (route) =>
    route.fulfill({
      status: 404,
      json: { error: { code: "not_found", message: "x", details: {} } },
    }),
  );
  await page.goto("/collections");
  await page.getByRole("button", { name: "「ブログ」を削除" }).click();
  collections = [];

  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("textbox").fill("blogs");
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "見つかりませんでした。",
  );
  await expect(page.getByText("コレクションはまだありません")).toBeVisible();

  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeFocused();
});

test("一覧から、コレクションのフィールドの定義を開いて戻れる", async ({
  page,
}) => {
  const collection = {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    version: 1,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  await page.route("**/api/collections/blogs", (route) =>
    route.fulfill({
      json: {
        ...collection,
        fields: [
          {
            id: "title",
            label: "タイトル",
            type: "text",
            required: true,
            description: "",
          },
        ],
      },
    }),
  );
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のフィールド" }).click();

  await expect(page).toHaveURL(/\/collections\/blogs\/schema$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "「ブログ」のフィールド" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row", { name: "タイトル title テキスト 必須" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "コレクションの一覧に戻る" }).click();
  await expect(page).toHaveURL(/\/collections$/);
});

test("URL の名前がコレクション名の規則に合わなければ、API を呼ばずにページがないと伝える", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route("**/api/**", async (route) => {
    requests.push(route.request().url());
    await route.fulfill({ json: {} });
  });
  await page.goto("/collections/..%2Fme/schema");

  await expect(page.getByText("ページが見つかりません")).toBeVisible();
  expect(requests).toEqual([]);
});

test("コレクションを消して同じ名前で作り直すと、前のフィールドは出ない", async ({
  page,
}) => {
  const collection = {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    version: 1,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  let collections = [collection];
  let deleted = false;
  await page.route("**/api/collections", async (route) => {
    if (route.request().method() === "POST") {
      collections = [
        { ...collection, id: "0194a000-0000-7000-8000-0000000000c2" },
      ];
      await route.fulfill({
        status: 201,
        json: { ...collections[0], fields: [] },
      });
      return;
    }
    await route.fulfill({ json: { collections } });
  });
  await page.route(/\/api\/collections\/blogs(\?|$)/, async (route) => {
    if (route.request().method() === "DELETE") {
      collections = [];
      deleted = true;
      await route.fulfill({ status: 204 });
      return;
    }
    // 作り直したあとの取得には応答せず、取れるまでの表示を確かめる
    if (!deleted) {
      await route.fulfill({
        json: {
          ...collection,
          fields: [
            {
              id: "title",
              label: "タイトル",
              type: "text",
              required: true,
              description: "",
            },
          ],
        },
      });
    }
  });
  await page.goto("/collections/blogs/schema");
  await expect(page.getByRole("row", { name: /title/ })).toBeVisible();
  await page.getByRole("link", { name: "コレクションの一覧に戻る" }).click();

  await page.getByRole("button", { name: "「ブログ」を削除" }).click();
  await page.getByRole("alertdialog").getByRole("textbox").fill("blogs");
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText("コレクションはまだありません")).toBeVisible();
  await page.getByRole("button", { name: "コレクションを作成" }).click();
  await page.getByLabel("表示名").fill("ブログ");
  await page.getByLabel("名前", { exact: true }).fill("blogs");
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await page.getByRole("link", { name: "「ブログ」のフィールド" }).click();

  await expect(page.getByText("読み込んでいます…")).toBeVisible();
  await expect(page.getByRole("row", { name: /title/ })).toBeHidden();
});
