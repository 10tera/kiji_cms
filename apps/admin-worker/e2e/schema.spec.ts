import { expect, type Page, test } from "@playwright/test";

// フィールドの定義の画面。管理 API の応答は差し替える（理由は collections.spec.ts）

const initial = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
  fields: [
    {
      id: "title",
      label: "タイトル",
      type: "text",
      required: true,
      description: "",
    },
    {
      id: "body",
      label: "本文",
      type: "textarea",
      required: false,
      description: "",
    },
  ],
};

const errorBody = (code: string) => ({
  error: { code, message: "x", details: {} },
});

/** 版を確かめて更新する、本物と同じふるまいの blogs。`server.collection` を変えると、ほかの人が更新したことになる */
async function serveBlogs(page: Page) {
  const server = {
    collection: initial,
    exists: true,
    respondToGet: true,
    patches: [] as (typeof initial)[],
  };
  await page.route("**/api/collections/blogs", async (route) => {
    if (!server.exists) {
      await route.fulfill({ status: 404, json: errorBody("not_found") });
      return;
    }
    if (route.request().method() === "PATCH") {
      const changes = route.request().postDataJSON();
      server.patches.push(changes);
      if (changes.version !== server.collection.version) {
        await route.fulfill({
          status: 409,
          json: errorBody("version_conflict"),
        });
        return;
      }
      server.collection = {
        ...server.collection,
        ...changes,
        version: changes.version + 1,
      };
      await route.fulfill({ json: server.collection });
      return;
    }
    if (server.respondToGet) {
      await route.fulfill({ json: server.collection });
    }
  });
  await page.goto("/collections/blogs/schema");
  return server;
}

test("フィールドを続けて編集すると、取り直しが終わらなくても、保存した内容と新しい版から始まる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "「タイトル」を編集" }).click();
  server.respondToGet = false;
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("題名");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("row", { name: "題名 title テキスト 必須" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "「本文」を編集" }).click();
  await dialog.getByLabel("説明文").fill("記事の中身");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();

  const [title, body] = initial.fields;
  const { id } = initial;
  expect(server.patches).toEqual([
    { id, version: 1, fields: [{ ...title, label: "題名" }, body] },
    {
      id,
      version: 2,
      fields: [
        { ...title, label: "題名" },
        { ...body, description: "記事の中身" },
      ],
    },
  ]);
});

test("ほかの人が先にフィールドを変えていたら、上書きせず、開き直すと最新の内容から編集できる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "「タイトル」を編集" }).click();
  server.collection = {
    ...initial,
    version: 2,
    fields: initial.fields.map((field) => ({
      ...field,
      label: `${field.label}（新）`,
    })),
  };

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("題名");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "ほかの人が先に更新しました。",
  );
  // このとき画面はもう取り直してあるが、開いたままもう一度保存しても上書きしない
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect.poll(() => server.patches.length).toBe(2);
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(server.collection.version).toBe(2);

  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await page.getByRole("button", { name: "「タイトル（新）」を編集" }).click();
  await dialog.getByLabel("表示名").fill("題名");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row", { name: "題名 title" })).toBeVisible();
  await expect(
    page.getByRole("row", { name: "本文（新） body" }),
  ).toBeVisible();
});

test("編集している間にコレクションがなくなっていたら、見つからないと伝える", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "「タイトル」を編集" }).click();
  server.exists = false;

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("題名");
  await dialog.getByRole("button", { name: "保存" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "コレクションが見つかりませんでした。",
  );
  await expect(dialog).toBeHidden();
});

test("フィールドを保存してすぐ一覧に戻っても、コレクションを新しい版から編集できる", async ({
  page,
}) => {
  const { fields: _fields, ...summary } = initial;
  let respondToList = true;
  await page.route("**/api/collections", async (route) => {
    if (respondToList) {
      await route.fulfill({ json: { collections: [summary] } });
    }
  });
  const server = await serveBlogs(page);
  const backLink = page.getByRole("link", { name: "コレクションの一覧に戻る" });
  // 一覧をキャッシュに入れてから、定義の画面に戻る
  await backLink.click();
  await page.getByRole("link", { name: "「ブログ」のフィールド" }).click();
  respondToList = false;

  await page.getByRole("button", { name: "「タイトル」を編集" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("題名");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();
  await backLink.click();
  await page.getByRole("button", { name: "「ブログ」を編集" }).click();
  await dialog.getByLabel("表示名").fill("日記");
  await dialog.getByRole("button", { name: "保存" }).click();

  await expect(dialog).toBeHidden();
  expect(server.collection).toMatchObject({ label: "日記", version: 3 });
});

test("フィールドを動かすとすぐ保存し、取り直しが終わらなくても続けて動かせる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  const rows = page.getByRole("row");
  await expect(rows).toHaveCount(3);
  server.respondToGet = false;

  await page.getByRole("button", { name: "「タイトル」を下へ移動" }).click();
  await expect(rows.nth(1)).toContainText("body");
  await page.getByRole("button", { name: "「タイトル」を上へ移動" }).click();
  await expect(rows.nth(1)).toContainText("title");

  const [title, body] = initial.fields;
  const { id } = initial;
  expect(server.patches).toEqual([
    { id, version: 1, fields: [body, title] },
    { id, version: 2, fields: [title, body] },
  ]);
});

test("ほかの人が先に変えていたら、動かさずに最新の並びを見せる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await expect(page.getByRole("row")).toHaveCount(3);
  server.collection = {
    ...initial,
    version: 2,
    fields: initial.fields.map((field) => ({
      ...field,
      label: `${field.label}（新）`,
    })),
  };

  await page.getByRole("button", { name: "「タイトル」を下へ移動" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "ほかの人が先に更新したため、移動しませんでした。",
  );
  await expect(page.getByRole("row").nth(1)).toContainText("タイトル（新）");
  expect(server.collection.version).toBe(2);
});

test("フィールドを足すとすぐ保存し、最後に出る。ほかの人が先に変えていても、入力を残したままやり直せる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "フィールドを追加" }).click();
  // 開いたあとで、ほかの人が本文の表示名を変えた
  const [title, body] = initial.fields;
  const theirs = [title, { ...body, label: "中身" }] as typeof initial.fields;
  server.collection = { ...initial, version: 2, fields: theirs };

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("カバー画像");
  await dialog.getByLabel("ID").fill("cover");
  await dialog.getByRole("combobox", { name: "種類" }).click();
  await page.getByRole("option", { name: "画像" }).click();
  await dialog.getByRole("button", { name: "追加" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "ほかの人が先に更新したため、追加しませんでした。",
  );
  await dialog.getByRole("button", { name: "追加" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row").last()).toContainText("カバー画像");
  // ほかの人の変更を残したまま、最後に足している
  expect(server.collection.fields).toEqual([
    ...theirs,
    {
      id: "cover",
      label: "カバー画像",
      type: "image",
      required: false,
      description: "",
    },
  ]);
});

test("ほかの人が先に同じ ID のフィールドを足していたら、やり直したときに ID の欄で伝える", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "フィールドを追加" }).click();
  const theirs = {
    id: "cover",
    label: "表紙",
    type: "image",
    required: false,
    description: "",
  };
  server.collection = {
    ...initial,
    version: 2,
    fields: [...initial.fields, theirs],
  };

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("カバー画像");
  await dialog.getByLabel("ID").fill("cover");
  await dialog.getByRole("button", { name: "追加" }).click();
  await expect(dialog.getByRole("alert")).toContainText("もう一度「追加」");
  await dialog.getByRole("button", { name: "追加" }).click();

  // やり直しても進まないので、「もう一度」の案内は残さない
  await expect(dialog.getByRole("alert")).toHaveText(
    "この ID はすでに使われています。",
  );
  expect(server.collection.version).toBe(2);
});

test("フィールドを削除する。ほかの人が先に変えていたら、その変更を残したまま、もう一度確かめてから消す", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "「本文」を削除" }).click();
  // 開いたあとで、ほかの人がタイトルの表示名を変えた
  const theirs = initial.fields.map((field) =>
    field.id === "title" ? { ...field, label: "題名" } : field,
  );
  server.collection = { ...initial, version: 2, fields: theirs };

  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "ほかの人が先に更新したため、削除しませんでした。",
  );
  expect(server.collection.fields).toEqual(theirs);

  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: "本文" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(server.collection.fields).toEqual(
    theirs.filter((field) => field.id === "title"),
  );
});

test("ほかの人が先に同じフィールドを消していたら、もう一度押すようには案内しない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.getByRole("button", { name: "「本文」を削除" }).click();
  server.collection = {
    ...initial,
    version: 2,
    fields: initial.fields.filter((field) => field.id !== "body"),
  };

  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "このフィールドは、すでに削除されています。このダイアログを閉じてください。",
  );
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(server.collection.version).toBe(2);
});

test("公開中の記事と合わない変更を断られたら、入力を残したまま別のタブで記事を開き、もう一度保存できる", async ({
  context,
  page,
}) => {
  await serveBlogs(page);
  const contentId = "0194a000-0000-7000-8000-0000000000d1";
  let isRejected = true;
  // あとから足した差し替えが先に呼ばれる
  await page.route("**/api/collections/blogs", async (route) => {
    if (route.request().method() === "PATCH" && isRejected) {
      await route.fulfill({
        status: 422,
        json: {
          error: {
            code: "schema_change_rejected",
            message: "x",
            details: {
              contents: [
                {
                  id: contentId,
                  slug: "hello",
                  locale: "ja",
                  status: "published",
                  title: "はじめまして",
                  problems: [{ fieldId: "body", reason: "required" }],
                },
              ],
              contentCount: 1,
            },
          },
        },
      });
      return;
    }
    await route.fallback();
  });

  await page.getByRole("button", { name: "「本文」を編集" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "必須にする" }).click();
  await dialog.getByLabel("既定値").fill("準備中");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog.getByRole("alert")).toContainText("公開中の記事 1 件が");

  const opened = context.waitForEvent("page");
  await dialog
    .getByRole("link", { name: "はじめまして（新しいタブで開く）" })
    .click();
  expect(new URL((await opened).url()).pathname).toBe(
    `/collections/blogs/${contentId}`,
  );

  isRejected = false;
  await expect(dialog.getByLabel("既定値")).toHaveValue("準備中");
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("row", { name: "本文 body テキストエリア 必須" }),
  ).toBeVisible();
});

test("日時の既定値を入力している間に通信が切れて戻っても、開いたときのタイムゾーンのまま保存する", async ({
  context,
  page,
}) => {
  const server = await serveBlogs(page);
  server.collection = {
    ...initial,
    fields: [
      {
        id: "startsAt",
        label: "開始日時",
        type: "datetime",
        required: true,
        description: "",
      },
    ],
  };
  let timeZone = "America/New_York";
  await page.route("**/api/settings", (route) =>
    route.fulfill({ json: { timeZone } }),
  );
  await page.reload();
  await page.getByRole("button", { name: "「開始日時」を編集" }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByLabel("既定値");
  await input.fill("2026-12-24T12:00");

  timeZone = "Asia/Tokyo";
  const refetched = page.waitForResponse("**/api/collections/blogs");
  await context.setOffline(true);
  await context.setOffline(false);
  // 同じきっかけで取り直されるコレクションが届くまで待つ
  await refetched;
  await expect(input).toHaveAccessibleDescription(
    /タイムゾーン: America\/New_York/,
  );
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();
  expect(server.patches[0]?.fields).toEqual([
    expect.objectContaining({ default: "2026-12-24T17:00:00.000Z" }),
  ]);
});

test("日時の既定値は、開くたびにタイムゾーンを読み、読めなければ読み込み直して、UTC で保存する", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.collection = {
    ...initial,
    fields: [
      {
        id: "startsAt",
        label: "開始日時",
        type: "datetime",
        required: false,
        description: "",
      },
    ],
  };
  await page.route("**/api/settings", (route) =>
    route.fulfill({ status: 403, json: errorBody("forbidden") }),
  );
  await page.reload();
  await page.getByRole("button", { name: "「開始日時」を編集" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "必須にする" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "この操作をする権限がありません。",
  );
  // 任意から必須への変更は、読めるまで保存しない
  const notReady = dialog.getByText(/読めていないため、保存しませんでした。/);
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(notReady).toBeVisible();
  expect(server.patches).toEqual([]);

  const serveTimeZone = (timeZone: string) =>
    page.route("**/api/settings", (route) =>
      route.fulfill({ json: { timeZone } }),
    );
  await serveTimeZone("America/New_York");
  await dialog.getByRole("button", { name: "もう一度読み込む" }).click();
  await dialog.getByLabel("既定値").fill("2026-12-24T12:00");
  await expect(notReady).toBeHidden();
  await dialog.getByRole("button", { name: "保存" }).click();
  await expect(dialog).toBeHidden();
  expect(server.patches[0]?.fields).toEqual([
    expect.objectContaining({
      required: true,
      default: "2026-12-24T17:00:00.000Z",
    }),
  ]);

  // 前に読んだタイムゾーンでは始めない
  await serveTimeZone("Asia/Tokyo");
  await page.getByRole("button", { name: "「開始日時」を編集" }).click();
  await expect(dialog.getByLabel("既定値")).toHaveValue("2026-12-25T02:00");
});

test("既定値のない必須のフィールドの追加を断られたら、既定値を決めてもう一度追加できる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  // あとから足した差し替えが先に呼ばれる
  await page.route("**/api/collections/blogs", async (route) => {
    if (
      route.request().method() === "PATCH" &&
      !route.request().postData()?.includes("準備中")
    ) {
      await route.fulfill({
        status: 422,
        json: {
          error: {
            code: "schema_change_rejected",
            message: "x",
            details: {
              contents: [
                {
                  id: "0194a000-0000-7000-8000-0000000000d1",
                  slug: "hello",
                  locale: "ja",
                  status: "published",
                  title: "はじめまして",
                  problems: [{ fieldId: "summary", reason: "required" }],
                },
              ],
              contentCount: 1,
            },
          },
        },
      });
      return;
    }
    await route.fallback();
  });

  await page.getByRole("button", { name: "フィールドを追加" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill("概要");
  await dialog.getByLabel("ID", { exact: true }).fill("summary");
  await dialog.getByRole("checkbox", { name: "必須にする" }).click();
  await dialog.getByRole("button", { name: "追加" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "公開中の記事が 1 件あるため",
  );
  expect(server.patches).toEqual([]);

  await dialog.getByLabel("既定値").fill("準備中");
  await dialog.getByRole("button", { name: "追加" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("row", { name: "概要 summary テキスト 必須" }),
  ).toBeVisible();
  expect(server.patches[0]?.fields.at(-1)).toMatchObject({
    required: true,
    default: "準備中",
  });
});

test("オフラインで必須の日時を追加しようとしたら、読み込めないことを伝え、つながったら既定値を入力できる", async ({
  context,
  page,
}) => {
  await serveBlogs(page);
  await page.route("**/api/settings", (route) =>
    route.fulfill({ json: { timeZone: "Asia/Tokyo" } }),
  );
  const add = page.getByRole("button", { name: "フィールドを追加" });
  // 画面が出る前に切ると、画面そのものを読み込めない
  await expect(add).toBeVisible();
  await context.setOffline(true);
  await expect.poll(() => page.evaluate("navigator.onLine")).toBe(false);
  await add.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "種類" }).click();
  await page.getByRole("option", { name: "日時" }).click();
  await dialog.getByRole("checkbox", { name: "必須にする" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "オフラインのため、読み込めません。つながると自動で読み込みます。",
  );
  await context.setOffline(false);
  await expect(dialog.getByLabel("既定値")).toBeVisible();
});
