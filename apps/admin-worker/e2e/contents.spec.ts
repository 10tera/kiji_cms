import { expect, type Page, test } from "@playwright/test";

// コンテンツの一覧・作成・編集の画面。管理 API の応答は差し替える（理由は collections.spec.ts）

const collection = {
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

interface Content {
  id: string;
  slug: string;
  version: number;
  draft: Record<string, unknown> | null;
  published: Record<string, unknown> | null;
}

const toJson = (content: Content) => ({
  ...content,
  status: !content.published
    ? "draft"
    : content.draft
      ? "published_with_draft"
      : "published",
  locale: "ja",
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  updatedAt: "2026-12-24T00:00:00.000Z",
  updatedBy: "0194a000-0000-7000-8000-0000000000e1",
  publishedAt: null,
  revisedAt: null,
});

/** 版を確かめて書き換える、本物と同じふるまいの blogs。`server.contents` を変えると、ほかの人が更新したことになる */
async function serveBlogs(page: Page, fields: object[] = collection.fields) {
  const server = { contents: [] as Content[] };
  await page.route("**/api/collections/blogs", (route) =>
    route.fulfill({ json: { ...collection, fields } }),
  );
  await page.route("**/api/collections/blogs/contents**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const { slug = "random", data } = request.postDataJSON();
      const created = {
        id: "0194a000-0000-7000-8000-0000000000d1",
        slug,
        version: 1,
        draft: data,
        published: null,
      };
      server.contents.push(created);
      await route.fulfill({ status: 201, json: toJson(created) });
      return;
    }
    await route.fulfill({
      json: {
        contents: server.contents.map(toJson),
        totalCount: server.contents.length,
        page: 1,
        limit: 20,
      },
    });
  });
  await page.route("**/api/collections/blogs/contents/**", async (route) => {
    const request = route.request();
    const [, id, action] =
      /contents\/([^/]+)(?:\/(\w+))?$/.exec(request.url()) ?? [];
    const content = server.contents.find((item) => item.id === id);
    if (!content) {
      await route.fulfill({
        status: 404,
        json: { error: { code: "not_found", message: "x" } },
      });
      return;
    }
    if (action) {
      const { version, data = content.draft } = request.postDataJSON();
      if (version !== content.version) {
        await route.fulfill({
          status: 409,
          json: { error: { code: "version_conflict", message: "x" } },
        });
        return;
      }
      content.version += 1;
      content.draft = action === "publish" ? null : data;
      content.published = action === "publish" ? data : content.published;
    }
    await route.fulfill({ json: toJson(content) });
  });
  return server;
}

test("コンテンツを作って下書きに保存し、公開して、一覧から開き直して編集できる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.goto("/collections/blogs");
  await expect(page.getByText("コンテンツはまだありません")).toBeVisible();

  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await page.getByLabel("スラッグ").fill("hello");
  await page.getByLabel("タイトル").fill("はじめまして");
  await page.getByRole("button", { name: "下書きを保存" }).click();

  // 作ったものの編集の画面に移り、そのまま公開できる
  await expect(page).toHaveURL(/\/collections\/blogs\/0194a000-/);
  await page.getByLabel("本文").fill("本文です");
  await page.getByRole("button", { name: "公開" }).click();
  await expect(page.getByText("公開しました")).toBeVisible();
  expect(server.contents[0]).toMatchObject({
    version: 2,
    draft: null,
    published: { title: "はじめまして", body: "本文です" },
  });

  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect(
    page.getByRole("row", { name: "はじめまして hello 公開中" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "はじめまして" }).click();
  await expect(page.getByLabel("本文")).toHaveValue("本文です");
  await page.getByLabel("本文").fill("直しました");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("公開中（下書きあり）")).toBeVisible();
  expect(server.contents[0]).toMatchObject({
    draft: { body: "直しました" },
    published: { body: "本文です" },
  });
});

test("ほかの人が先に更新していたら上書きせず、開き直すと最新の内容から編集できる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  const mine: Content = {
    id: "0194a000-0000-7000-8000-0000000000d1",
    slug: "hello",
    version: 1,
    draft: { title: "はじめまして", body: null },
    published: null,
  };
  server.contents = [mine];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByLabel("本文").fill("私の変更");

  server.contents = [
    { ...mine, version: 2, draft: { title: "題名", body: "ほかの人の変更" } },
  ];
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "開いたあとで更新されていたため、保存しませんでした。",
  );
  await expect(page.getByLabel("本文")).toHaveValue("私の変更");
  expect(server.contents[0]?.version).toBe(2);

  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await page.getByRole("link", { name: "題名" }).click();
  await expect(page.getByLabel("本文")).toHaveValue("ほかの人の変更");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
});

test("URL の ID がコンテンツの ID の形でなければ、API を呼ばずに「見つからない」と出す", async ({
  page,
}) => {
  const requested: string[] = [];
  await page.route("**/api/**", async (route) => {
    requested.push(route.request().url());
    await route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/collections/blogs/unknown");
  await expect(page.getByText("ページが見つかりません")).toBeVisible();
  expect(requested).toEqual([]);
});

test("前に開いた記事が消されていたら、古い内容で編集を始めさせない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [
    {
      id: "0194a000-0000-7000-8000-0000000000d1",
      slug: "hello",
      version: 1,
      draft: { title: "はじめまして", body: null },
      published: null,
    },
  ];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
  await page.goBack();
  await expect(page.getByRole("link", { name: "はじめまして" })).toBeVisible();

  server.contents = [];
  await page.goForward();
  await expect(page.getByRole("alert")).toContainText("見つかりませんでした。");
  await expect(page.getByLabel("タイトル")).toHaveCount(0);
});

test("数値・日付・セレクト・真偽値を入力して公開でき、途中まで打った日付は空として保存しない", async ({
  page,
}) => {
  const common = { required: false, description: "" };
  const server = await serveBlogs(page, [
    { ...common, id: "price", label: "価格", type: "number", integer: true },
    { ...common, id: "day", label: "開催日", type: "date" },
    {
      ...common,
      id: "category",
      label: "分類",
      type: "select",
      options: ["お知らせ", "ブログ"],
    },
    {
      ...common,
      id: "pinned",
      label: "固定する",
      type: "boolean",
      required: true,
      default: false,
    },
  ]);
  await page.goto("/collections/blogs/new");
  await page.getByLabel("価格").fill("1200");
  await page.getByRole("combobox", { name: "分類" }).click();
  await page.getByRole("option", { name: "ブログ" }).click();
  await page.getByRole("checkbox", { name: "固定する" }).click();

  // 年月日の最初の部分だけを打つ
  await page.getByLabel("開催日").focus();
  await page.keyboard.type("1");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByLabel("開催日")).toHaveAccessibleDescription(
    "日付を最後まで入力するか、空にしてください。",
  );
  expect(server.contents).toEqual([]);

  await page.getByLabel("開催日").fill("2026-12-24");
  await page.getByRole("button", { name: "公開" }).click();
  await expect(page.getByText("公開しました")).toBeVisible();
  expect(server.contents[0]?.published).toEqual({
    price: 1200,
    day: "2026-12-24",
    category: "ブログ",
    pinned: true,
  });

  // 開き直しても、同じ値が欄に入る
  await page.reload();
  await expect(page.getByLabel("価格")).toHaveValue("1200");
  await expect(page.getByLabel("開催日")).toHaveValue("2026-12-24");
  await expect(page.getByRole("combobox", { name: "分類" })).toContainText(
    "ブログ",
  );
  await expect(page.getByRole("checkbox", { name: "固定する" })).toBeChecked();
});

test("前からある記事に値のない真偽値は、ほかの欄だけを直しても未設定のまま残る", async ({
  page,
}) => {
  const server = await serveBlogs(page, [
    ...collection.fields,
    {
      id: "pinned",
      label: "固定する",
      type: "boolean",
      required: false,
      description: "",
    },
  ]);
  server.contents = [
    {
      id: "0194a000-0000-7000-8000-0000000000d1",
      slug: "hello",
      version: 1,
      draft: null,
      published: { title: "はじめまして", body: null, pinned: null },
    },
  ];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await expect(page.getByRole("combobox", { name: "固定する" })).toContainText(
    "未設定",
  );
  await page.getByLabel("本文").fill("直しました");
  await page.getByRole("button", { name: "公開" }).click();
  await expect(page.getByText("公開しました")).toBeVisible();
  expect(server.contents[0]?.published).toMatchObject({
    body: "直しました",
    pinned: null,
  });
});
