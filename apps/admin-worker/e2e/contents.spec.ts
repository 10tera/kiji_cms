import { expect, type Page, type Route, test } from "@playwright/test";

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
  /** オブジェクト形式では null */
  slug: string | null;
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
async function serveBlogs(
  page: Page,
  fields: object[] = collection.fields,
  kind = "list",
) {
  const server = { contents: [] as Content[] };
  await page.route("**/api/collections/blogs", (route) =>
    route.fulfill({ json: { ...collection, fields, kind } }),
  );
  await page.route("**/api/collections/blogs/contents**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const { slug = kind === "list" ? "random" : null, data } =
        request.postDataJSON();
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
    const query = new URL(request.url()).searchParams;
    const status = query.get("status");
    const number = Number(query.get("page"));
    const contents = server.contents
      .map(toJson)
      .filter(
        (content) =>
          !status ||
          content.status === status ||
          (status === "published" && content.published),
      );
    await route.fulfill({
      json: {
        contents: contents.slice((number - 1) * 20, number * 20),
        totalCount: contents.length,
        page: number,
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
    if (request.method() === "DELETE") {
      server.contents = server.contents.filter((item) => item !== content);
      await route.fulfill({ status: 204 });
      return;
    }
    if (action === "slug") {
      content.slug = request.postDataJSON().slug;
    } else if (action) {
      const { version, data = content.draft } = request.postDataJSON();
      if (version !== content.version) {
        await route.fulfill({
          status: 409,
          json: { error: { code: "version_conflict", message: "x" } },
        });
        return;
      }
      content.version += 1;
      if (action === "unpublish") {
        content.draft ??= content.published;
        content.published = null;
      } else {
        content.draft = action === "publish" ? null : data;
        content.published = action === "publish" ? data : content.published;
      }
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
  await page.getByRole("button", { name: "公開", exact: true }).click();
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
  await page.getByRole("button", { name: "保存せずに移動" }).click();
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
  await page.getByRole("button", { name: "公開", exact: true }).click();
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

const startsAt = {
  id: "startsAt",
  label: "開始日時",
  type: "datetime",
  required: false,
  description: "",
};

const serveTimeZone = (page: Page, timeZone: string) =>
  page.route("**/api/settings", (route) =>
    route.fulfill({ json: { timeZone } }),
  );

test("日時は CMS のタイムゾーンで入力して UTC で保存し、日付だけでは保存しない", async ({
  page,
}) => {
  const server = await serveBlogs(page, [startsAt]);
  await serveTimeZone(page, "America/New_York");
  await page.goto("/collections/blogs/new");
  const input = page.getByLabel("開始日時");
  await expect(input).toHaveAccessibleDescription(
    "タイムゾーン: America/New_York",
  );

  // 日付だけを打つ。値は空なので、離れるときの確認でも変更とみなすことを確かめる
  await input.focus();
  await page.keyboard.type("11012026");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(input).toHaveAccessibleDescription(
    /日付と時刻を最後まで入力するか、空にしてください。/,
  );
  expect(server.contents).toEqual([]);
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await page.getByRole("button", { name: "編集を続ける" }).click();

  // 夏時間が終わって 2 回ある時刻は、選んだほうで保存する
  await input.fill("2026-11-01T01:30");
  await page.getByRole("radio", { name: "2 回目（UTC-05:00）" }).click();
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  expect(server.contents[0]?.draft).toEqual({
    startsAt: "2026-11-01T06:30:00.000Z",
  });

  await page.reload();
  await expect(input).toHaveValue("2026-11-01T01:30");
  await expect(
    page.getByRole("radio", { name: "2 回目（UTC-05:00）" }),
  ).toBeChecked();
});

const forbid = (route: Route) =>
  route.fulfill({
    status: 403,
    json: { error: { code: "forbidden", message: "x" } },
  });

test("日時がなければ設定を待たずに開き、残りの取得は取り消す", async ({
  page,
}) => {
  await serveBlogs(page);
  // 応答しない。あとから 401 が届くと、ページを読み込み直して入力が消えてしまう
  await page.route("**/api/settings", () => {});
  const canceled = page.waitForEvent("requestfailed", (request) =>
    request.url().endsWith("/api/settings"),
  );
  await page.goto("/collections/blogs/new");
  await expect(page.getByLabel("タイトル")).toBeVisible();
  await canceled;
});

test("タイムゾーンを読めなければ、日時のある記事は理由を出して開かず、読み込み直せる。日時がなければ開く", async ({
  page,
}) => {
  const server = await serveBlogs(page, [...collection.fields, startsAt]);
  server.contents = [{ ...saved, draft: { title: "はじめまして" } }];
  await page.route("**/api/settings", forbid);
  for (const path of ["new", saved.id]) {
    await page.goto(`/collections/blogs/${path}`);
    await expect(page.getByRole("alert")).toContainText(
      "この操作をする権限がありません。",
    );
    await expect(page.getByLabel("タイトル")).toHaveCount(0);
  }

  // ブラウザが知らない名前でも開かない
  await serveTimeZone(page, "Mars/Olympus");
  await page.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "このブラウザは、CMS のタイムゾーンに対応していません。",
  );

  await serveTimeZone(page, "Asia/Tokyo");
  await page.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(page.getByLabel("開始日時")).toBeVisible();

  await serveBlogs(page);
  await page.route("**/api/settings", forbid);
  await page.goto("/collections/blogs/new");
  await expect(page.getByLabel("タイトル")).toBeVisible();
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
  await page.getByRole("button", { name: "公開", exact: true }).click();
  await expect(page.getByText("公開しました")).toBeVisible();
  expect(server.contents[0]?.published).toMatchObject({
    body: "直しました",
    pinned: null,
  });
});

const saved: Content = {
  id: "0194a000-0000-7000-8000-0000000000d1",
  slug: "hello",
  version: 1,
  draft: { title: "はじめまして", body: null },
  published: null,
};

test("保存していない変更があれば、移動する前に確認する。変更がなければ確認しない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto("/collections/blogs");
  const open = () => page.getByRole("link", { name: "はじめまして" }).click();
  const back = page.getByRole("link", { name: "コンテンツの一覧に戻る" });
  const dialog = page.getByRole("alertdialog", {
    name: "保存していない変更があります",
  });
  const body = page.getByLabel("本文");

  // 打ってから元に戻したものは、変更とみなさない
  await open();
  await body.fill("書きかけ");
  await body.fill("");
  await back.click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);

  await open();
  await body.fill("書きかけ");
  await back.click();
  await dialog.getByRole("button", { name: "編集を続ける" }).click();
  await expect(dialog).toBeHidden();
  await expect(body).toHaveValue("書きかけ");

  // 戻るボタンでも確認し、残るときは URL も入力も変えない
  await page.goBack();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(body).toHaveValue("書きかけ");

  // 保存したあとは確認しない
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);

  await open();
  await body.fill("捨てる");
  await back.click();
  await dialog.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  expect(server.contents[0]?.draft).toMatchObject({ body: "書きかけ" });

  // 戻るボタンからでも、捨てて移動できる
  await open();
  await body.fill("捨てる");
  await page.goBack();
  await dialog.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});

test("保存していない変更があれば、再読み込みの前にブラウザの確認を出す", async ({
  page,
}) => {
  await serveBlogs(page);
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  await page.goto("/collections/blogs/new");
  await page.getByLabel("タイトル").click();
  await page.reload();
  expect(asked).toEqual([]);

  await page.getByLabel("タイトル").fill("書きかけ");
  await page.reload();
  expect(asked).toEqual(["beforeunload"]);
});

test("保存のときにログインが切れていても、読み込み直さずに入力を残し、もう一度保存できる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  await page.getByLabel("本文").fill("書きかけ");
  let loggedIn = false;
  await page.route("**/contents/*/draft", (route) =>
    loggedIn
      ? route.fallback()
      : route.fulfill({
          status: 401,
          json: { error: { code: "unauthenticated", message: "x" } },
        }),
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "ログインが切れたため、保存しませんでした。",
  );
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");

  loggedIn = true;
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  expect(server.contents[0]?.draft).toMatchObject({ body: "書きかけ" });
});

/** `finish` を呼ぶまで、当てはまるリクエストに応答しない */
async function holdRequests(page: Page, url: string | RegExp, method: string) {
  const gate = new EventTarget();
  const finished = new Promise((resolve) => {
    gate.addEventListener("finish", resolve, { once: true });
  });
  await page.route(url, async (route) => {
    if (route.request().method() === method) {
      await finished;
    }
    await route.fallback();
  });
  return { finish: () => gate.dispatchEvent(new Event("finish")) };
}

test("作成を送っている間に戻ろうとして残ったら、作り終えてから編集の画面に移り、戻ると一覧に着く", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await page.getByLabel("タイトル").fill("題名");
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.goBack();
  const dialog = page.getByRole("alertdialog", {
    name: "まだ保存が終わっていません",
  });
  await expect(dialog).toBeVisible();

  // 確認している間に作り終えても、答えるまで移らない
  creating.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "この画面で待つ" }).click();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toHaveValue("題名");
  expect(server.contents).toHaveLength(1);

  await page.goBack();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});

test("作成を送っている間にリンクで離れようとして残ったら、作り終えてから編集の画面に移る", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.goto("/collections/blogs/new");
  await page.getByLabel("タイトル").fill("題名");
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "まだ保存が終わっていません",
  });
  await expect(dialog).toBeVisible();
  creating.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await expect(page).toHaveURL(/\/new$/);
  await dialog.getByRole("button", { name: "この画面で待つ" }).click();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toHaveValue("題名");
});

for (const { answer, url } of [
  { answer: "編集を続ける", url: /0194a000-/ },
  { answer: "保存せずに移動", url: /\/collections\/blogs$/ },
]) {
  test(`「戻る」の確認が出ている間に「進む」を押しても、「${answer}」のとおりになる`, async ({
    page,
  }) => {
    const server = await serveBlogs(page);
    server.contents = [{ ...saved }];
    const asked: string[] = [];
    page.on("dialog", (dialog) => {
      asked.push(dialog.type());
      void dialog.dismiss();
    });
    await page.goto("/collections/blogs");
    await page.getByRole("link", { name: "はじめまして" }).click();
    const body = page.getByLabel("本文");
    await body.fill("書きかけ");
    const dialog = page.getByRole("alertdialog", {
      name: "保存していない変更があります",
    });
    await page.goBack();
    await expect(dialog).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/0194a000-/);
    await dialog.getByRole("button", { name: answer }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(url);
    if (answer === "編集を続ける") {
      await expect(body).toHaveValue("書きかけ");
      // 次の「戻る」でも、また確認する
      await page.goBack();
      await dialog.getByRole("button", { name: "保存せずに移動" }).click();
    }
    await expect(
      page.getByRole("link", { name: "はじめまして" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/collections\/blogs$/);
    // ページを読み込み直そうとしていない
    expect(asked).toEqual([]);
  });
}

test("作成を送っている間の「戻る」の確認中に作り終え、「進む」を押してから残っても、編集の画面に移る", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await page.getByLabel("タイトル").fill("題名");
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.goBack();
  const dialog = page.getByRole("alertdialog", {
    name: "まだ保存が終わっていません",
  });
  await expect(dialog).toBeVisible();
  creating.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/new$/);
  await dialog.getByRole("button", { name: "この画面で待つ" }).click();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toBeEnabled();
  await page.goBack();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});

test("「戻る」の確認が出ている間にもう一度「戻る」を押しても、残れば元の画面のままで、次も確認する", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByLabel("本文").fill("書きかけ");
  const dialog = page.getByRole("alertdialog");
  await page.goBack();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/collections$/);
  await dialog.getByRole("button", { name: "編集を続ける" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");
  await page.goBack();
  await dialog.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});

test("作成を送っている間に、履歴にあるもう 1 つの作成の画面へ移っても、作り終えたら編集の画面に移る", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.goto("/collections/blogs");
  const create = page.getByRole("link", { name: "コンテンツを作成" });
  await create.click();
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await create.click();
  await page.getByLabel("タイトル").fill("題名");
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.evaluate("history.go(-2)");
  const leave = page.getByRole("button", { name: "移動する" });
  await expect(leave).toBeVisible();
  creating.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await leave.click();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toBeEnabled();
});

test("保存を待つ確認が出ている間に保存が済み、もう一度「戻る」を押したら、確認を残さずに移る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  await page.getByRole("link", { name: "はじめまして" }).click();
  await expect(page.getByLabel("本文")).toBeVisible();
  // 読み込み済みの画面のコードを捨てる
  await page.reload();
  await page.getByLabel("本文").fill("書きかけ");
  const screen = await holdCollectionsScreen(page);
  const saving = await holdRequests(page, "**/contents/*/draft", "PUT");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.goBack();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  saving.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await page.goBack();
  // 移動先を読み込んでいる間も、答えられない確認を残さない
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("本文")).toBeVisible();
  screen.finish();
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/collections$/);
});

const COLLECTIONS_SCREEN = /routes\/collections\/index\.tsx\?.*tsr-split/;

/** コレクションの一覧の画面のコードを、`finish` を呼ぶまで返さない。リンクを押しても、今の画面が残る */
const holdCollectionsScreen = (page: Page) =>
  holdRequests(page, COLLECTIONS_SCREEN, "GET");

test("移動を選び、移動先を読み込んでいる間に作り終えても、編集の画面に引き戻さない。読み込み中に戻れば、編集の画面に移る", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [] } }),
  );
  for (const comesBack of [false, true]) {
    await page.goto("/collections/blogs/new");
    await page.getByLabel("タイトル").fill("題名");
    const screen = await holdCollectionsScreen(page);
    const creating = await holdRequests(
      page,
      "**/api/collections/blogs/contents",
      "POST",
    );
    await page.getByRole("button", { name: "下書きを保存" }).click();
    await page.getByRole("link", { name: "コレクション", exact: true }).click();
    await page.getByRole("button", { name: "移動する" }).click();
    await expect(page).toHaveURL(/\/collections$/);
    creating.finish();
    await expect(page.getByText("下書きを保存しました")).toBeVisible();
    if (comesBack) {
      await page.goBack();
      await expect(page).toHaveURL(/0194a000-/);
      await expect(page.getByLabel("タイトル")).toBeEnabled();
      screen.finish();
    } else {
      screen.finish();
      await expect(
        page.getByRole("heading", { level: 1, name: "コレクション" }),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/collections$/);
    }
  }
});

test("移動を選び、移動先を読み込んでいる間に「戻る」を押したら、聞かずに入力を残して戻り、次に離れるときはまた確認する", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  const body = page.getByLabel("本文");
  await body.fill("書きかけ");
  const screen = await holdCollectionsScreen(page);
  const link = page.getByRole("link", { name: "コレクション", exact: true });
  const dialog = page.getByRole("alertdialog");
  await link.click();
  await dialog.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page.goBack();
  await expect(page).toHaveURL(/0194a000-/);
  // 先に選んだ移動先の読み込みが済んでも、編集の画面のままにする
  const loaded = page.waitForResponse(COLLECTIONS_SCREEN);
  screen.finish();
  await (await loaded).finished();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/0194a000-/);
  await expect(body).toHaveValue("書きかけ");

  await link.click();
  await dialog.getByRole("button", { name: "編集を続ける" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/0194a000-/);
  await expect(body).toHaveValue("書きかけ");
});

test("移動先を読み込んでいる間に、別のリンクで出た確認で残ったら、先に選んだ移動も取り消して編集の画面に残す", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  const body = page.getByLabel("本文");
  await body.fill("書きかけ");
  const screen = await holdCollectionsScreen(page);
  const dialog = page.getByRole("alertdialog");
  const media = page.getByRole("link", { name: "メディア" });
  await page.getByRole("link", { name: "コレクション", exact: true }).click();
  await dialog.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await media.click();
  await dialog.getByRole("button", { name: "編集を続ける" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/0194a000-/);
  // 先に選んだ移動先の読み込みが済んでも、編集の画面のままにする
  const loaded = page.waitForResponse(COLLECTIONS_SCREEN);
  screen.finish();
  await (await loaded).finished();
  await media.click();
  await dialog.getByRole("button", { name: "編集を続ける" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/0194a000-/);
  await expect(body).toHaveValue("書きかけ");
});

for (const { how, act } of [
  {
    how: "別のリンク",
    act: (page: Page) => page.getByRole("link", { name: "メディア" }).click(),
  },
  { how: "「進む」", act: (page: Page) => page.goForward() },
  {
    // 編集の画面の履歴は、リンクでの移動で上書きされて、もう残っていない
    how: "続けて別のリンクへの移動も選んだあとのリンク",
    act: async (page: Page) => {
      await holdRequests(page, /routes\/media\/index\.tsx\?.*tsr-split/, "GET");
      await page.getByRole("link", { name: "メディア" }).click();
      await page.getByRole("button", { name: "保存せずに移動" }).click();
      await expect(page).toHaveURL(/\/media$/);
      await page.getByRole("link", { name: "API キー" }).click();
    },
  },
]) {
  test(`「戻る」で移動を選び、移動先を読み込んでいる間に、${how}で出た確認で残ったら、編集の画面に残す`, async ({
    page,
  }) => {
    const server = await serveBlogs(page);
    server.contents = [{ ...saved }];
    await page.route("**/api/collections", (route) =>
      route.fulfill({ json: { collections: [collection] } }),
    );
    await page.goto("/collections");
    await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
    await page.getByRole("link", { name: "はじめまして" }).click();
    const body = page.getByLabel("本文");
    await expect(body).toBeVisible();
    // 読み込み済みの画面のコードを捨てる
    await page.reload();
    await body.fill("書きかけ");
    const screen = await holdCollectionsScreen(page);
    const dialog = page.getByRole("alertdialog");
    await page.evaluate("history.go(-2)");
    await dialog.getByRole("button", { name: "保存せずに移動" }).click();
    await expect(page).toHaveURL(/\/collections$/);
    await expect(dialog).toHaveCount(0);
    await act(page);
    await dialog.getByRole("button", { name: "編集を続ける" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/0194a000-/);
    const loaded = page.waitForResponse(COLLECTIONS_SCREEN);
    screen.finish();
    await (await loaded).finished();
    await expect(body).toHaveValue("書きかけ");

    // 次に「戻る」で離れるときは、また確認する
    await page.goBack();
    await dialog.getByRole("button", { name: "編集を続ける" }).click();
    await expect(page).toHaveURL(/0194a000-/);
    await expect(body).toHaveValue("書きかけ");
  });
}

for (const steps of [1, 2]) {
  test(`変更がなくて確認なしで ${steps} つ戻り、続けてリンクで離れても、読み込み中に入力してから出た確認で残ったら、編集の画面に残す`, async ({
    page,
  }) => {
    const server = await serveBlogs(page);
    server.contents = [{ ...saved }];
    await page.route("**/api/collections", (route) =>
      route.fulfill({ json: { collections: [collection] } }),
    );
    await page.goto("/collections");
    await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
    await page.getByRole("link", { name: "はじめまして" }).click();
    const body = page.getByLabel("本文");
    await expect(body).toBeVisible();
    // 読み込み済みの画面のコードを捨てる
    await page.reload();
    await expect(body).toBeVisible();
    const screens = await holdRequests(
      page,
      /routes\/(collections|media)\/.*index\.tsx\?.*tsr-split/,
      "GET",
    );
    await page.evaluate(`history.go(-${steps})`);
    await expect(page).not.toHaveURL(/0194a000-/);
    const loaded = page.waitForResponse(
      /routes\/media\/index\.tsx\?.*tsr-split/,
    );
    await page.getByRole("link", { name: "メディア" }).click();
    await expect(page).toHaveURL(/\/media$/);
    await body.fill("書きかけ");
    await page.getByRole("link", { name: "API キー" }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "編集を続ける" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/0194a000-/);
    screens.finish();
    await (await loaded).finished();
    await expect(body).toHaveValue("書きかけ");
    await page.goBack();
    await expect(dialog).toBeVisible();
  });
}

test("作成を送っている間に移動を選び、読み込み中に出た確認で残ったら、作り終えてから編集の画面に移り、戻ると作成の前の画面に着く", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await page.getByLabel("タイトル").fill("題名");
  await holdCollectionsScreen(page);
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  const dialog = page.getByRole("alertdialog");
  await page.getByRole("link", { name: "コレクション", exact: true }).click();
  await dialog.getByRole("button", { name: "移動する" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page.getByRole("link", { name: "メディア" }).click();
  await dialog.getByRole("button", { name: "この画面で待つ" }).click();
  await expect(page).toHaveURL(/\/new$/);
  creating.finish();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toBeEnabled();
  await page.goBack();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});

test("「戻る」で移動を選び、移動先を読み込んでいる間に「進む」を押したら、聞かずに入力を残して戻る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  await page.getByRole("link", { name: "はじめまして" }).click();
  await expect(page.getByLabel("本文")).toBeVisible();
  // 読み込み済みの画面のコードを捨てる
  await page.reload();
  await page.getByLabel("本文").fill("書きかけ");
  await holdCollectionsScreen(page);
  const dialog = page.getByRole("alertdialog");
  await page.evaluate("history.go(-2)");
  await dialog.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await expect(dialog).toHaveCount(0);
  await page.evaluate("history.go(2)");
  await expect(page).toHaveURL(/0194a000-/);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");
});

test("移動先を読み込んでいる間に出た確認に答えずに「戻る」を押したら、確認を閉じ、作り終えていれば編集の画面に移る", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.goto("/collections/blogs/new");
  await page.getByLabel("タイトル").fill("題名");
  await holdCollectionsScreen(page);
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  const dialog = page.getByRole("alertdialog");
  const media = page.getByRole("link", { name: "メディア" });
  await page.getByRole("link", { name: "コレクション", exact: true }).click();
  await dialog.getByRole("button", { name: "移動する" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await media.click();
  await expect(dialog).toBeVisible();
  creating.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toBeEnabled();
});

test("作成を送っている間に移動を選び、読み込み中に「戻る」を押したら、聞かずに戻り、作り終えたら編集の画面に移る", async ({
  page,
}) => {
  await serveBlogs(page);
  await page.goto("/collections/blogs/new");
  await page.getByLabel("タイトル").fill("題名");
  await holdCollectionsScreen(page);
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.getByRole("link", { name: "コレクション", exact: true }).click();
  await page.getByRole("button", { name: "移動する" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByLabel("タイトル")).toHaveValue("題名");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  creating.finish();
  await expect(page).toHaveURL(/0194a000-/);
  await expect(page.getByLabel("タイトル")).toBeEnabled();
});

test("移動を選び、移動先を読み込んでいる間に消し終えても、一覧に引き戻さない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection] } }),
  );
  // コレクションの一覧 → コンテンツの一覧 → 編集の画面
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  await page.getByRole("link", { name: "はじめまして" }).click();
  await expect(page.getByLabel("本文")).toBeVisible();
  // 読み込み済みの画面のコードを捨てる
  await page.reload();
  await page.getByLabel("本文").fill("書きかけ");
  const screen = await holdCollectionsScreen(page);
  const deleting = await holdRequests(page, "**/contents/*", "DELETE");
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  // 削除の確認が開いている間はリンクを押せないので、履歴で 2 つ戻る
  await page.evaluate("history.go(-2)");
  await page.getByRole("button", { name: "保存せずに移動" }).click();
  deleting.finish();
  await expect(page.getByText("コンテンツを削除しました")).toBeVisible();
  screen.finish();
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/collections$/);
});

test("確認している間に保存が失敗したら、保存していない変更があると伝え直す", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  await page.getByLabel("本文").fill("書きかけ");
  await page.route("**/contents/*/draft", (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: "unauthenticated", message: "x" } },
    }),
  );
  const saving = await holdRequests(page, "**/contents/*/draft", "PUT");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect(
    page.getByRole("alertdialog", { name: "まだ保存が終わっていません" }),
  ).toBeVisible();

  saving.finish();
  const dialog = page.getByRole("alertdialog", {
    name: "保存していない変更があります",
  });
  await dialog.getByRole("button", { name: "編集を続ける" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "ログインが切れたため、保存しませんでした。",
  );
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");
});

test("保存を送っている間に打ち足した分は、保存が終わっても変更として残る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  const body = page.getByLabel("本文");
  await body.fill("送る分");
  const saving = await holdRequests(page, "**/contents/*/draft", "PUT");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await body.fill("送る分と、打ち足した分");
  saving.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  expect(server.contents[0]?.draft).toMatchObject({ body: "送る分" });

  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect(
    page.getByRole("alertdialog", { name: "保存していない変更があります" }),
  ).toBeVisible();
});

test("途中まで打った日付も、保存していない変更とみなす", async ({ page }) => {
  await serveBlogs(page, [
    {
      id: "day",
      label: "開催日",
      type: "date",
      required: false,
      description: "",
    },
  ]);
  await page.goto("/collections/blogs/new");
  await page.getByLabel("開催日").focus();
  await page.keyboard.type("1");
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect(
    page.getByRole("alertdialog", { name: "保存していない変更があります" }),
  ).toBeVisible();
});

test("非公開にしても保存していない入力は残り、変更として扱ったまま、続けて保存できる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved, draft: null, published: saved.draft }];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByLabel("本文").fill("書きかけ");
  await page.getByRole("button", { name: "非公開にする" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "非公開にする" })
    .click();
  await expect(page.getByText("非公開にしました")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  expect(server.contents[0]).toMatchObject({
    draft: { title: "はじめまして", body: null },
    published: null,
  });
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");

  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await page.getByRole("button", { name: "編集を続ける" }).click();
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  expect(server.contents[0]?.draft).toMatchObject({ body: "書きかけ" });
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect(
    page.getByRole("row", { name: "はじめまして hello 下書き" }),
  ).toBeVisible();
});

test("削除すると、保存していない入力があっても確認を重ねずに一覧へ戻り、戻るボタンで消したものに戻らない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto("/collections");
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByLabel("本文").fill("書きかけ");
  // 取り直しが終わらなくても、消したものを一覧に見せない
  const listing = await holdRequests(
    page,
    "**/api/collections/blogs/contents?**",
    "GET",
  );
  await page.getByRole("button", { name: "削除" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();
  expect(server.contents).toHaveLength(1);

  await page.getByRole("button", { name: "削除" }).click();
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  await expect(page.getByText("コンテンツを削除しました")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "はじめまして" })).toBeHidden();
  listing.finish();
  await expect(page.getByText("コンテンツはまだありません")).toBeVisible();
  expect(server.contents).toEqual([]);

  await page.goBack();
  await expect(page).not.toHaveURL(/0194a000-/);
});

test("削除を送っている間に戻ろうとして残っても、消し終えたら一覧に移る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByLabel("本文").fill("書きかけ");
  const deleting = await holdRequests(page, "**/contents/*", "DELETE");
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await page.goBack();
  const leave = page.getByRole("alertdialog", {
    name: "保存していない変更があります",
  });
  await expect(leave).toBeVisible();
  deleting.finish();
  await expect(page.getByText("コンテンツを削除しました")).toBeVisible();
  await leave.getByRole("button", { name: "この画面で待つ" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  await expect(page.getByText("コンテンツはまだありません")).toBeVisible();
});

/** `done` の通知が出る前に始まった一覧の取得に、始まったときの内容を、通知が出たあとに返す */
async function delayStaleList(page: Page, server: { contents: Content[] }) {
  const state = { requested: false };
  const done = page.getByText(/^(下書きを保存|コンテンツを削除)しました$/);
  await page.route("**/api/collections/blogs/contents?**", async (route) => {
    if (await done.isVisible()) {
      await route.fallback();
      return;
    }
    const contents = server.contents.map(toJson);
    state.requested = true;
    await done.waitFor();
    await route.fulfill({
      json: { contents, totalCount: contents.length, page: 1, limit: 20 },
    });
  });
  return state;
}

test("保存を送っている間に一覧へ移り、読み込み終える前に保存が済んでも、保存した内容を一覧に出す", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  await page.getByLabel("タイトル").fill("直しました");
  const saving = await holdRequests(page, "**/contents/*/draft", "PUT");
  const list = await delayStaleList(page, server);
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /移動/ })
    .click();
  await expect.poll(() => list.requested).toBe(true);
  saving.finish();
  await expect(page.getByRole("link", { name: "直しました" })).toBeVisible();
  // 差し替えの処理が残ったままテストが終わると、失敗になる
  await page.unrouteAll({ behavior: "wait" });
});

test("削除を送っている間に一覧へ移り、読み込み終える前に削除が済んでも、消したものを一覧に残さない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  const deleting = await holdRequests(page, "**/contents/*", "DELETE");
  const list = await delayStaleList(page, server);
  // 一覧を読み込み終える前に編集の画面へ戻り、「進む」で一覧へ移れるようにする
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect.poll(() => list.requested).toBe(true);
  await page.goBack();
  list.requested = false;
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await page.goForward();
  await expect.poll(() => list.requested).toBe(true);
  deleting.finish();
  await expect(page.getByText("コンテンツはまだありません")).toBeVisible();
  // 差し替えの処理が残ったままテストが終わると、失敗になる
  await page.unrouteAll({ behavior: "wait" });
});

test("非公開を送っている間に離れたあとで失敗したら、移った先で伝える", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved, draft: null, published: saved.draft }];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  const unpublishing = await holdRequests(
    page,
    "**/contents/*/unpublish",
    "POST",
  );
  await page.getByRole("button", { name: "非公開にする" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "非公開にする" })
    .click();
  await page.goBack();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  // ほかの人が先に更新していた
  server.contents = [{ ...saved, version: 2, published: saved.draft }];
  unpublishing.finish();
  await expect(
    page.getByText("非公開にできたかを確かめられませんでした。"),
  ).toBeVisible();
});

test("スラッグの変更を送っている間に戻ろうとしたら、送ったものは取り消されないと伝え、残れば変え終わる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByLabel("本文").fill("書きかけ");
  const changing = await holdRequests(page, "**/contents/*/slug", "PATCH");
  await page.getByRole("button", { name: "スラッグを変更" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("スラッグ").fill("renamed");
  await dialog.getByRole("button", { name: "変更する" }).click();
  await page.goBack();
  const leaving = page.getByRole("alertdialog");
  await expect(leaving).toContainText(
    "送った操作は、移動しても取り消されません。",
  );
  await leaving.getByRole("button", { name: "この画面で待つ" }).click();
  changing.finish();
  await expect(page.getByText("スラッグを変更しました")).toBeVisible();
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");
  expect(server.contents[0]?.slug).toBe("renamed");
});

test("状態で絞り込むと 1 ページ目から見せ、URL に残し、フィールドの列の選択は開き直しても残る", async ({
  page,
}) => {
  const server = await serveBlogs(page, [
    ...collection.fields,
    {
      id: "author",
      label: "著者",
      type: "text",
      required: false,
      description: "",
    },
  ]);
  server.contents = Array.from({ length: 25 }, (_, index) => ({
    ...saved,
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
    slug: `s${index}`,
    draft: index === 0 ? null : { title: `下書き${index}`, author: "山田" },
    published: index === 0 ? { title: "公開した記事", author: "佐藤" } : null,
  }));
  await page.goto("/collections/blogs");
  await expect(
    page.getByRole("row", { name: "公開した記事 s0 公開中 佐藤" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "次へ" }).click();
  await expect(page).toHaveURL(/page=2/);

  const filter = page.getByRole("combobox", { name: "状態で絞り込む" });
  await filter.click();
  await page.getByRole("option", { name: "下書き", exact: true }).click();
  await expect(page).toHaveURL(/\/blogs\?status=draft$/);
  await expect(page.getByText("1 / 2 ページ（全 24 件）")).toBeVisible();
  // 取り直している間も絞り込みの欄は残り、フォーカスが外れない
  await expect(filter).toBeFocused();
  await page.getByRole("button", { name: "次へ" }).click();
  await expect(page).toHaveURL(/status=draft/);
  await expect(page.getByText("2 / 2 ページ（全 24 件）")).toBeVisible();

  await page.getByRole("button", { name: "表示する列" }).click();
  await page.getByRole("menuitemcheckbox", { name: "著者" }).click();
  await expect(page.getByRole("columnheader", { name: "著者" })).toBeHidden();
  await page.reload();
  await expect(page.getByText("2 / 2 ページ（全 24 件）")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "状態" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "著者" })).toBeHidden();

  // 壊れた URL は、絞り込みなしで開く
  await page.goto("/collections/blogs?status=broken");
  await expect(page.getByText("1 / 2 ページ（全 25 件）")).toBeVisible();
});

test("画像の列は選ぶまで読み込まず、選ぶと画像を出し、読み込めないものはそう伝える", async ({
  page,
}) => {
  const server = await serveBlogs(page, [
    ...collection.fields,
    {
      id: "cover",
      label: "メイン画像",
      type: "image",
      required: false,
      description: "",
    },
  ]);
  const seaId = "0194a000-0000-7000-8000-0000000000f1";
  const goneId = "0194a000-0000-7000-8000-0000000000f2";
  server.contents = [seaId, goneId].map((mediaId, index) => ({
    ...saved,
    id: `0194a000-0000-7000-8000-00000000010${index}`,
    slug: `s${index}`,
    draft: { title: `記事${index}`, cover: { mediaId, alt: "海" } },
    published: null,
  }));
  const requested: string[] = [];
  await page.route("**/api/media/*/file", async (route) => {
    const url = route.request().url();
    requested.push(url);
    await route.fulfill(
      url.includes(seaId)
        ? {
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100"/>',
          }
        : { status: 404, json: { error: { code: "not_found", message: "" } } },
    );
  });
  await page.goto("/collections/blogs");
  await expect(page.getByRole("link", { name: "記事0" })).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "メイン画像" }),
  ).toBeHidden();
  expect(requested).toEqual([]);

  await page.getByRole("button", { name: "表示する列" }).click();
  await page.getByRole("menuitemcheckbox", { name: "メイン画像" }).click();
  await page.keyboard.press("Escape");
  const image = page
    .getByRole("row", { name: /記事0/ })
    .getByRole("img", { name: "海" });
  await expect(image).toHaveJSProperty("naturalWidth", 400);
  await expect(
    page.getByRole("row", { name: /記事1/ }).getByText("画像を表示できません"),
  ).toBeVisible();
});

test("絞り込んだ一覧の 2 ページ目から開いた編集と作成の画面は、同じ位置の一覧に戻る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = Array.from({ length: 23 }, (_, index) => ({
    ...saved,
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
    slug: `s${index}`,
    draft: index === 0 ? null : { title: `下書き${index}` },
    published: index === 0 ? { title: "公開した記事" } : null,
  }));
  const back = page.getByRole("link", { name: "コンテンツの一覧に戻る" });
  const expectSamePosition = async (position: string) => {
    await expect(page.getByText(position)).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "状態で絞り込む" }),
    ).toHaveText(/^下書き/);
  };
  await page.goto("/collections/blogs?status=draft&page=2");
  await expectSamePosition("2 / 2 ページ（全 22 件）");

  // 編集の画面を読み込み直しても、戻る位置は残る
  await page.getByRole("link", { name: "下書き22" }).click();
  await expect(page.getByLabel("タイトル")).toHaveValue("下書き22");
  await page.reload();
  await back.click();
  await expectSamePosition("2 / 2 ページ（全 22 件）");

  // 作成のあとに移る編集の画面からも戻れる
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await page.getByLabel("タイトル").fill("新しい記事");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page).toHaveURL(/0194a000-/);
  await back.click();
  await expectSamePosition("2 / 2 ページ（全 23 件）");

  await page.getByRole("link", { name: "下書き22" }).click();
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText("コンテンツを削除しました")).toBeVisible();
  await expectSamePosition("2 / 2 ページ（全 22 件）");
});

test("最後のページの唯一の記事を消すと、絞り込んだまま、記事のある最後のページに移る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = Array.from({ length: 41 }, (_, index) => ({
    ...saved,
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
    slug: `s${index}`,
    draft: { title: `下書き${index}` },
  }));
  await page.goto("/collections/blogs?status=draft&page=3");
  await page.getByRole("link", { name: "下書き40" }).click();
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText("2 / 2 ページ（全 40 件）")).toBeVisible();
  await expect(page.getByRole("link", { name: "下書き39" })).toBeVisible();
  const url = new URL(page.url());
  expect(url.searchParams.get("status")).toBe("draft");
  expect(url.searchParams.get("page")).toBe("2");

  // 履歴に残っている、なくなったページに戻っても同じ
  await page.goBack();
  await expect(page).toHaveURL(/[?&]page=2(?:&|$)/);
  await expect(page.getByText("2 / 2 ページ（全 40 件）")).toBeVisible();
});

test("なくなったページの取り直しに失敗したら、前の件数で移らずに理由を出し、やり直せる", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  const all = Array.from({ length: 41 }, (_, index) => ({
    ...saved,
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
    slug: `s${index}`,
    draft: { title: `下書き${index}` },
  }));
  server.contents = all;
  // 履歴を 3 → 2 → 3 ページ目にする
  await page.goto("/collections/blogs?page=3");
  await page.getByRole("button", { name: "前へ" }).click();
  await expect(page.getByText("2 / 3 ページ（全 41 件）")).toBeVisible();
  await page.getByRole("button", { name: "次へ" }).click();
  await expect(page.getByText("3 / 3 ページ（全 41 件）")).toBeVisible();

  // ほかの人が 1 件消したあとで、最初の 3 ページ目に戻ると、2 ページ目に移る
  await page.goBack();
  await expect(page.getByText("2 / 3 ページ（全 41 件）")).toBeVisible();
  server.contents = all.slice(0, 40);
  await page.goBack();
  await expect(page.getByText("2 / 2 ページ（全 40 件）")).toBeVisible();

  // また 41 件に増えたのに、取り直しに失敗した
  server.contents = all;
  const listing = "**/api/collections/blogs/contents?page=3";
  await page.route(listing, (route) =>
    route.fulfill({
      status: 403,
      json: { error: { code: "forbidden", message: "x" } },
    }),
  );
  await page.goForward();
  await page.goForward();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/page=3$/);
  await page.unroute(listing);
  await page.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(page.getByText("3 / 3 ページ（全 41 件）")).toBeVisible();
});

test("スラッグを変えると、保存していない入力を残したまますぐに反映し、一覧にも出る", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved, draft: null, published: saved.draft }];
  await page.goto(`/collections/blogs/${saved.id}`);
  await page.getByLabel("本文").fill("書きかけ");
  await page.getByRole("button", { name: "スラッグを変更" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("スラッグ").fill("renamed");
  await expect(
    dialog.getByText("/v1/blogs/hello から /v1/blogs/renamed に変わります。"),
  ).toBeVisible();
  // ログインが切れていても、読み込み直さずに入力を残し、もう一度実行できる
  const path = "**/contents/*/slug";
  await page.route(path, (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: "unauthenticated", message: "x" } },
    }),
  );
  await dialog.getByRole("button", { name: "変更する" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "ログインが切れたため、実行しませんでした。",
  );
  await expect(dialog.getByLabel("スラッグ")).toHaveValue("renamed");
  await page.unroute(path);
  await dialog.getByRole("button", { name: "変更する" }).click();
  await expect(page.getByText("スラッグを変更しました")).toBeVisible();
  expect(server.contents[0]).toMatchObject({ slug: "renamed", draft: null });
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");

  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("公開中（下書きあり）")).toBeVisible();
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await expect(page.getByRole("cell", { name: "renamed" })).toBeVisible();
});

for (const { open, submit, path, method, done } of [
  {
    open: "非公開にする",
    submit: "非公開にする",
    path: "**/contents/*/unpublish",
    method: "POST",
    done: "非公開にしました",
  },
  {
    open: "削除",
    submit: "削除する",
    path: "**/contents/*",
    method: "DELETE",
    done: "コンテンツを削除しました",
  },
]) {
  test(`「${open}」のときにログインが切れていても、読み込み直さずに入力を残し、もう一度実行できる`, async ({
    page,
  }) => {
    const server = await serveBlogs(page);
    server.contents = [{ ...saved, draft: null, published: saved.draft }];
    // 読み込み直そうとすると、保存していない変更があるので、ブラウザの確認が出る
    const asked: string[] = [];
    page.on("dialog", (dialog) => {
      asked.push(dialog.type());
      void dialog.accept();
    });
    await page.goto(`/collections/blogs/${saved.id}`);
    await page.getByLabel("本文").fill("書きかけ");
    let loggedIn = false;
    await page.route(path, (route) =>
      loggedIn || route.request().method() !== method
        ? route.fallback()
        : route.fulfill({
            status: 401,
            json: { error: { code: "unauthenticated", message: "x" } },
          }),
    );
    await page.getByRole("button", { name: open }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: submit }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "ログインが切れたため、実行しませんでした。",
    );
    expect(asked).toEqual([]);
    expect(server.contents[0]?.published).not.toBeNull();
    await expect(page.getByLabel("本文")).toHaveValue("書きかけ");

    loggedIn = true;
    await dialog.getByRole("button", { name: submit }).click();
    await expect(page.getByText(done)).toBeVisible();
  });
}

/** オブジェクト形式の blogs と、それが並ぶコレクションの一覧 */
async function serveObject(page: Page) {
  const server = await serveBlogs(page, collection.fields, "object");
  await page.route("**/api/collections", (route) =>
    route.fulfill({
      json: { collections: [{ ...collection, kind: "object" }] },
    }),
  );
  return server;
}

test("オブジェクト形式は、一覧を挟まずに作成の画面を開き、作ったあとも同じ URL で編集・公開・削除できる", async ({
  page,
}) => {
  const server = await serveObject(page);
  await page.goto("/collections");
  const open = page.getByRole("link", { name: "「ブログ」のコンテンツ" });
  await open.click();
  await page.getByLabel("タイトル").fill("サイトの設定");
  await expect(page.getByLabel("スラッグ")).toHaveCount(0);
  await page.getByRole("button", { name: "下書きを保存" }).click();
  // 非公開や削除のボタンは、編集の画面にだけある
  const remove = page.getByRole("button", { name: "削除" });
  await expect(remove).toBeVisible();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  await page.getByLabel("本文").fill("本文です");
  await page.getByRole("button", { name: "公開", exact: true }).click();
  await expect(page.getByText("公開しました")).toBeVisible();
  expect(server.contents).toMatchObject([
    { published: { title: "サイトの設定", body: "本文です" } },
  ]);

  await page.getByRole("link", { name: "コレクションの一覧に戻る" }).click();
  await open.click();
  await expect(page.getByLabel("本文")).toHaveValue("本文です");
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  await remove.click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText("コンテンツを削除しました")).toBeVisible();
  await expect(page).toHaveURL(/\/collections$/);
  expect(server.contents).toEqual([]);
});

test("オブジェクト形式で、作成の画面や ID の URL を開いても、コレクションの URL で編集の画面を開く", async ({
  page,
}) => {
  const server = await serveObject(page);
  server.contents = [{ ...saved, slug: null }];
  const missingId = "0194a000-0000-7000-8000-0000000000d9";
  for (const path of ["new", saved.id, missingId]) {
    await page.goto(`/collections/blogs/${path}`);
    await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
    await expect(page).toHaveURL(/\/collections\/blogs$/);
  }

  // 消したあとの URL を開いても、作成の画面になる
  server.contents = [];
  await page.goto(`/collections/blogs/${saved.id}`);
  await expect(page.getByLabel("タイトル")).toHaveValue("");
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});

test("オブジェクト形式でも、作成を送っている間に戻ろうとして残ったら、作り終えてから編集の画面になる", async ({
  page,
}) => {
  await serveObject(page);
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  await page.getByLabel("タイトル").fill("題名");
  const creating = await holdRequests(
    page,
    "**/api/collections/blogs/contents",
    "POST",
  );
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.goBack();
  const dialog = page.getByRole("alertdialog", {
    name: "まだ保存が終わっていません",
  });
  await expect(dialog).toBeVisible();
  creating.finish();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "この画面で待つ" }).click();
  await expect(page.getByRole("button", { name: "削除" })).toBeVisible();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  await expect(page.getByLabel("タイトル")).toHaveValue("題名");
  await expect(page.getByLabel("タイトル")).toBeEnabled();
});

test("オブジェクト形式で、コンテンツがあるかを確かめられなければ、理由を出してやり直せる", async ({
  page,
}) => {
  const server = await serveObject(page);
  server.contents = [{ ...saved }];
  const listing = "**/api/collections/blogs/contents?**";
  await page.route(listing, (route) =>
    route.fulfill({
      status: 403,
      json: { error: { code: "forbidden", message: "x" } },
    }),
  );
  await page.goto("/collections/blogs");
  await expect(page.getByRole("alert")).toContainText(
    "この操作をする権限がありません。",
  );
  await page.unroute(listing);
  await page.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
});

test("オブジェクト形式の編集中に通信が切れて戻っても、取り直さずに入力を残す", async ({
  page,
}) => {
  const server = await serveObject(page);
  server.contents = [{ ...saved, slug: null }];
  await page.goto("/collections/blogs");
  await page.getByLabel("本文").fill("書きかけ");
  // 取り直しに失敗すると、フォームが消える
  const requested: string[] = [];
  await page.route("**/api/**", (route) => {
    requested.push(route.request().url());
    return route.fulfill({
      status: 403,
      json: { error: { code: "forbidden", message: "x" } },
    });
  });
  await page.context().setOffline(true);
  await expect.poll(() => page.evaluate("navigator.onLine")).toBe(false);
  await page.context().setOffline(false);
  await expect.poll(() => page.evaluate("navigator.onLine")).toBe(true);
  // 取り直すなら、戻った時点で始まる。画面の処理が一巡するのを待つ
  await page.evaluate("new Promise((resolve) => setTimeout(resolve, 300))");
  expect(requested).toEqual([]);
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");
});

test("オフラインで一覧を絞り込むと、読み込めないことを伝え、つながると自動で読み込む", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto("/collections/blogs");
  await expect(page.getByRole("link", { name: "はじめまして" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByRole("combobox", { name: "状態で絞り込む" }).click();
  await page.getByRole("option", { name: "下書き", exact: true }).click();
  await expect(
    page.getByText(
      "オフラインのため、読み込めません。つながると自動で読み込みます。",
    ),
  ).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByRole("link", { name: "はじめまして" })).toBeVisible();
});

test("オフラインで保存すると、理由を出して入力を残し、つながっても勝手に送らない", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [{ ...saved }];
  await page.goto(`/collections/blogs/${saved.id}`);
  await page.getByLabel("本文").fill("書きかけ");
  // オフラインでも差し替えた応答は返るので、通信も失敗させる
  const attempts: string[] = [];
  const disconnect = (route: Route) => {
    attempts.push(route.request().method());
    return route.abort("internetdisconnected");
  };
  await page.route("**/api/**", disconnect);
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText(/通信でき/)).toBeVisible();
  expect(attempts).toEqual(["PUT"]);

  await page.context().setOffline(false);
  await expect.poll(() => page.evaluate("navigator.onLine")).toBe(true);
  // 送るなら、戻った時点で始まる。画面の処理が一巡するのを待つ
  await page.evaluate("new Promise((resolve) => setTimeout(resolve, 300))");
  expect(attempts).toEqual(["PUT"]);
  await expect(page.getByLabel("本文")).toHaveValue("書きかけ");

  await page.unroute("**/api/**", disconnect);
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  expect(server.contents[0]?.draft).toMatchObject({ body: "書きかけ" });
});

for (const { screen, path, kind } of [
  {
    screen: "編集の画面",
    path: `/collections/blogs/${saved.id}`,
    kind: "list",
  },
  { screen: "作成の画面", path: "/collections/blogs/new", kind: "list" },
  {
    screen: "オブジェクト形式の画面",
    path: "/collections/blogs",
    kind: "object",
  },
]) {
  test(`コレクションの名前の変更を送っている間に${screen}へ移り、入力を始めたあとで変更が済んでも、取り直さずに入力を残す`, async ({
    page,
  }) => {
    const server = await serveBlogs(page, collection.fields, kind);
    server.contents = [{ ...saved }];
    await page.route("**/api/collections", (route) =>
      route.fulfill({ json: { collections: [{ ...collection, kind }] } }),
    );
    await page.goto(path);
    await expect(page.getByLabel("本文")).toBeVisible();
    await page.getByRole("link", { name: "コレクション", exact: true }).click();
    await page.getByRole("button", { name: "「ブログ」を編集" }).click();
    await page.getByLabel("名前", { exact: true }).fill("posts");
    // 名前が変わったので、前の名前では取れなくなる
    const requested: string[] = [];
    let renamed = false;
    await page.route("**/api/collections/blogs{,/**}", async (route) => {
      const request = route.request();
      if (request.method() === "PATCH") {
        await route.fulfill({
          json: { ...collection, kind, name: "posts", version: 2 },
        });
        renamed = true;
      } else if (renamed) {
        requested.push(request.url());
        await route.fulfill({
          status: 404,
          json: { error: { code: "not_found", message: "x" } },
        });
      } else {
        await route.fallback();
      }
    });
    const renaming = await holdRequests(
      page,
      "**/api/collections/blogs",
      "PATCH",
    );
    await page.getByRole("button", { name: "保存" }).click();
    await page.goBack();
    await page.getByLabel("本文").fill("書きかけ");

    const response = page.waitForResponse(
      (candidate) => candidate.request().method() === "PATCH",
    );
    renaming.finish();
    await response;
    // 取り直すなら、変更が済んだ時点で始まる。画面の処理が一巡するのを待つ
    await page.evaluate("new Promise((resolve) => setTimeout(resolve, 300))");
    await expect(page.getByLabel("本文")).toHaveValue("書きかけ");
    expect(requested).toEqual([]);
  });
}

test("編集の画面から、履歴で別の記事の編集の画面に直接移ったら、その記事を開く", async ({
  page,
}) => {
  const server = await serveBlogs(page);
  server.contents = [
    { ...saved },
    {
      ...saved,
      id: "0194a000-0000-7000-8000-0000000000d2",
      slug: "second",
      draft: { title: "2 本目", body: null },
    },
  ];
  await page.goto("/collections/blogs");
  await page.getByRole("link", { name: "はじめまして" }).click();
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await page.getByRole("link", { name: "2 本目" }).click();
  await expect(page.getByLabel("タイトル")).toHaveValue("2 本目");
  await page.evaluate("history.go(-2)");
  await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
});

test("作成の画面から、履歴で別のコレクションの作成の画面に直接移ったら、そのコレクションの欄を出す", async ({
  page,
}) => {
  await serveBlogs(page);
  const news = {
    ...collection,
    id: "0194a000-0000-7000-8000-0000000000c2",
    name: "news",
    label: "お知らせ",
    fields: [{ ...collection.fields[0], label: "見出し" }],
  };
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [collection, news] } }),
  );
  await page.route("**/api/collections/news", (route) =>
    route.fulfill({ json: news }),
  );
  await page.route("**/api/collections/news/contents?**", (route) =>
    route.fulfill({
      json: { contents: [], totalCount: 0, page: 1, limit: 20 },
    }),
  );
  await page.goto("/collections/blogs/new");
  await expect(page.getByLabel("タイトル")).toBeVisible();
  await page.getByRole("link", { name: "コレクション", exact: true }).click();
  await page.getByRole("link", { name: "「お知らせ」のコンテンツ" }).click();
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await expect(page.getByLabel("見出し")).toBeVisible();
  await page.evaluate("history.go(-3)");
  await expect(page.getByLabel("タイトル")).toBeVisible();
  await expect(page.getByLabel("見出し")).toBeHidden();
});

test("オブジェクト形式から、履歴で別のオブジェクト形式に移ったら、そちらのコンテンツを開く", async ({
  page,
}) => {
  const server = await serveObject(page);
  server.contents = [{ ...saved, slug: null }];
  const other = {
    ...collection,
    id: "0194a000-0000-7000-8000-0000000000c2",
    name: "company",
    label: "会社",
    kind: "object",
  };
  await page.route("**/api/collections", (route) =>
    route.fulfill({
      json: { collections: [{ ...collection, kind: "object" }, other] },
    }),
  );
  await page.route("**/api/collections/company", (route) =>
    route.fulfill({ json: other }),
  );
  await page.route("**/api/collections/company/contents?**", (route) =>
    route.fulfill({
      json: { contents: [], totalCount: 0, page: 1, limit: 20 },
    }),
  );
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
  await page.getByRole("link", { name: "コレクションの一覧に戻る" }).click();
  await page.getByRole("link", { name: "「会社」のコンテンツ" }).click();
  await expect(page.getByLabel("タイトル")).toHaveValue("");
  await page.evaluate("history.go(-2)");
  await expect(page).toHaveURL(/\/blogs$/);
  await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
});

test("オブジェクト形式の削除を送っている間に離れたあとで失敗したら、コレクションを開いて確かめるよう伝える", async ({
  page,
}) => {
  const server = await serveObject(page);
  server.contents = [{ ...saved, slug: null }];
  await page.goto("/collections");
  await page.getByRole("link", { name: "「ブログ」のコンテンツ" }).click();
  // コレクションの一覧にも「削除」があるので、移るのを待つ
  await expect(page.getByLabel("タイトル")).toHaveValue("はじめまして");
  await page.route("**/contents/*", (route) =>
    route.request().method() === "DELETE"
      ? route.fulfill({
          status: 403,
          json: { error: { code: "forbidden", message: "x" } },
        })
      : route.fallback(),
  );
  const deleting = await holdRequests(page, "**/contents/*", "DELETE");
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/collections$/);
  deleting.finish();
  await expect(
    page.getByText("コレクションを開いて確かめてください。"),
  ).toBeVisible();
});
