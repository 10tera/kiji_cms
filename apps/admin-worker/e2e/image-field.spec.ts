import { expect, type Page, test } from "@playwright/test";

// 記事の画像の欄から、メディアの一覧の画像を選ぶ。管理 API の応答は差し替える（理由は collections.spec.ts）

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
      required: false,
      description: "",
    },
    {
      id: "hero",
      label: "メイン画像",
      type: "image",
      required: true,
      description: "",
    },
  ],
};

const content = {
  id: "0194a000-0000-7000-8000-0000000000d1",
  slug: "hello",
  locale: "ja",
  status: "draft",
  draft: { title: "題名", hero: null } as object,
  published: null,
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  updatedAt: "2026-12-24T00:00:00.000Z",
  updatedBy: "0194a000-0000-7000-8000-0000000000e1",
  publishedAt: null,
  revisedAt: null,
};

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const mediaOf = (number: number, filename: string) => ({
  id: `0194a000-0000-7000-8000-0000000000f${number}`,
  key: "key",
  filename,
  contentType: "image/png",
  size: png.length,
  width: 1,
  height: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
});

const unauthenticated = {
  status: 401,
  json: { error: { code: "unauthenticated", message: "x" } },
};

async function openEditor(page: Page, id = content.id) {
  const server = {
    media: [mediaOf(1, "海.png")],
    loggedIn: true,
    /** 送られた画像の応答を返してよいか */
    released: true,
    /** 作成と削除の応答を返してよいか */
    settled: true,
    saved: [] as unknown[],
  };
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [] } }),
  );
  await page.route("**/api/collections/blogs", (route) =>
    route.fulfill({ json: collection }),
  );
  await page.route(/\/contents(\?.*)?$/, async (route) => {
    if (route.request().method() === "POST") {
      await expect.poll(() => server.settled).toBe(true);
      await route.fulfill({ status: 201, json: content });
      return;
    }
    await route.fulfill({
      json: { contents: [content], totalCount: 1, page: 1, limit: 20 },
    });
  });
  await page.route("**/api/collections/blogs/contents/**", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: content });
      return;
    }
    if (route.request().method() === "DELETE") {
      await route.fulfill({ status: 204 });
      return;
    }
    const { data } = route.request().postDataJSON();
    server.saved.push(data);
    await route.fulfill({ json: { ...content, version: 2, draft: data } });
  });
  await page.route("**/api/media/*/file", (route) =>
    route.fulfill({ contentType: "image/png", body: png }),
  );
  await page.route("**/api/media?**", async (route) => {
    const request = route.request();
    if (!server.loggedIn) {
      await route.fulfill(unauthenticated);
    } else if (request.method() === "POST") {
      await expect.poll(() => server.released).toBe(true);
      const filename =
        new URL(request.url()).searchParams.get("filename") ?? "";
      const created = mediaOf(server.media.length + 1, filename);
      server.media.unshift(created);
      await route.fulfill({ status: 201, json: created });
    } else {
      await route.fulfill({
        json: {
          media: server.media,
          totalCount: server.media.length,
          page: 1,
          limit: 20,
        },
      });
    }
  });
  await page.goto(`/collections/blogs/${id}`);
  const hero = page.getByRole("group", { name: "メイン画像（必須）" });
  const picker = page.getByRole("dialog", { name: "画像を選ぶ" });
  return { server, hero, picker };
}

test("メディアの一覧から選ぶか、その場でアップロードした画像を、代替テキストと一緒に保存できる", async ({
  page,
}) => {
  const { server, hero, picker } = await openEditor(page);
  await hero.getByRole("button", { name: "画像を選ぶ" }).click();
  await picker.getByRole("button", { name: "海.png" }).click();
  await expect(picker).toHaveCount(0);
  await expect(
    hero.getByRole("button", { name: "画像を変える" }),
  ).toBeFocused();
  await hero.getByLabel("代替テキスト").fill("海");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();

  await hero.getByRole("button", { name: "画像を変える" }).click();
  await picker
    .getByLabel("画像をアップロード")
    .setInputFiles({ name: "空.png", mimeType: "image/png", buffer: png });
  await picker.getByRole("button", { name: "空.png" }).click();
  await expect(hero.getByLabel("代替テキスト")).toHaveValue("海");
  await page.getByRole("button", { name: "公開", exact: true }).click();
  await expect
    .poll(() => server.saved)
    .toEqual([
      { title: "題名", hero: { mediaId: mediaOf(1, "").id, alt: "海" } },
      { title: "題名", hero: { mediaId: mediaOf(2, "").id, alt: "海" } },
    ]);
});

test("選ぶときにログインが切れていても、読み込み直さずに入力を残す", async ({
  page,
}) => {
  const { server, hero, picker } = await openEditor(page);
  const title = page.getByLabel("タイトル");
  await title.fill("書きかけ");
  server.loggedIn = false;
  await hero.getByRole("button", { name: "画像を選ぶ" }).click();
  await expect(picker.getByRole("alert")).toContainText(
    "別のタブで管理画面を開いてログインし直してから",
  );
  await expect(title).toHaveValue("書きかけ");

  server.loggedIn = true;
  await picker.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(picker.getByRole("button", { name: "海.png" })).toBeVisible();

  // 一度開いたあとに切れても、前の一覧と一緒に伝える
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(hero.getByRole("button", { name: "画像を選ぶ" })).toBeFocused();
  server.loggedIn = false;
  await hero.getByRole("button", { name: "画像を選ぶ" }).click();
  await expect(picker.getByRole("alert")).toContainText("ログインが切れました");
  server.loggedIn = true;
  await picker.getByRole("button", { name: "もう一度読み込む" }).click();
  await expect(picker.getByRole("alert")).toHaveCount(0);

  // 送るときに切れていても、同じ
  server.loggedIn = false;
  await picker
    .getByLabel("画像をアップロード")
    .setInputFiles({ name: "空.png", mimeType: "image/png", buffer: png });
  await expect(
    picker
      .getByRole("region", { name: "アップロードの結果" })
      .getByText(/別のタブで管理画面を開いてログインし直してから/),
  ).toBeVisible();
  await expect(title).toHaveValue("書きかけ");
});

test("画像を送っている間にほかの画面へ移るときは確認し、保存していない変更があれば 1 回だけ確認する", async ({
  page,
}) => {
  const editor = await openEditor(page);
  const { server, hero } = editor;
  const messages = await startUploading(page, editor);
  const leave = page.getByRole("link", { name: "コレクション", exact: true });
  await leave.click();
  await expect.poll(() => messages).toHaveLength(1);
  await expect(hero).toBeVisible();

  await page.getByLabel("タイトル").fill("書きかけ");
  await leave.click();
  await page.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  expect(messages).toHaveLength(1);
  server.released = true;
  await expect.poll(() => server.media.length).toBe(2);
});

/** 画像を送っている途中のまま、選ぶダイアログを閉じる。出たブラウザの確認は断り、文言を返す */
async function startUploading(
  page: Page,
  { server, hero, picker }: Awaited<ReturnType<typeof openEditor>>,
) {
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  server.released = false;
  await hero.getByRole("button", { name: "画像を選ぶ" }).click();
  await picker
    .getByLabel("画像をアップロード")
    .setInputFiles({ name: "空.png", mimeType: "image/png", buffer: png });
  await expect(picker.getByText("送っています…")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  return messages;
}

test("画像を送っている間でも、作成と削除が済んだあとの移動は止めない", async ({
  page,
}) => {
  const editor = await openEditor(page, "new");
  const messages = await startUploading(page, editor);
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page).toHaveURL(new RegExp(`/blogs/${content.id}$`));

  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(2);
  await startUploading(page, editor);
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  expect(messages).toEqual([]);
  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(3);
});

test("離れるかを聞いている間に作成が済んでも、画像を送っていることを重ねて聞かない", async ({
  page,
}) => {
  const editor = await openEditor(page, "new");
  const messages = await startUploading(page, editor);
  await page.getByLabel("タイトル").fill("書きかけ");
  editor.server.settled = false;
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.getByRole("link", { name: "コレクション", exact: true }).click();
  const leave = page.getByRole("button", { name: "移動する" });
  await expect(leave).toBeVisible();
  editor.server.settled = true;
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await leave.click();
  await expect(page).toHaveURL(/\/collections$/);
  expect(messages).toEqual([]);
  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(2);
});
