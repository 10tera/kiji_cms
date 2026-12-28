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
    uploadFails: false,
    /** 作成の応答を返してよいか */
    settled: true,
    saved: [] as unknown[],
  };
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [] } }),
  );
  await page.route("**/api/collections/blogs", (route) =>
    route.fulfill({ json: collection }),
  );
  // 画像を選ぶダイアログを開くたびに、設定の上限を取り直す
  await page.route("**/api/settings", (route) =>
    route.fulfill(
      server.loggedIn
        ? { json: { timeZone: "Asia/Tokyo", maxMediaSize: 1_048_576 } }
        : unauthenticated,
    ),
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
    } else if (request.method() === "POST" && server.uploadFails) {
      await route.fulfill({ status: 500, json: {} });
    } else if (request.method() === "POST") {
      await expect.poll(() => server.released).toBe(true);
      const filename =
        new URL(request.url()).searchParams.get("filename") ?? "";
      const created = mediaOf(server.media.length + 1, filename);
      server.media.unshift(created);
      await route.fulfill({ status: 201, json: created });
    } else {
      const number = Number(new URL(request.url()).searchParams.get("page"));
      await route.fulfill({
        json: {
          media: server.media.slice((number - 1) * 20, number * 20),
          totalCount: server.media.length,
          page: number,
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
  await expect(picker.getByText(/1 枚 1 MB まで送れます/)).toBeVisible();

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

test("なくなったページは最後のページに移り、送り直した画像は 1 ページ目で選べる", async ({
  page,
}) => {
  const { server, hero, picker } = await openEditor(page);
  const all = Array.from({ length: 21 }, (_, index) => ({
    ...mediaOf(1, `写真${index}.png`),
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
  }));
  server.media = all;
  const open = hero.getByRole("button", { name: "画像を選ぶ" });
  await open.click();
  await picker.getByRole("button", { name: "次へ" }).click();
  await expect(
    picker.getByRole("button", { name: "写真20.png" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);

  server.media = all.slice(0, 20);
  await open.click();
  await expect(picker.getByRole("button", { name: "写真0.png" })).toBeVisible();

  server.media = all;
  server.uploadFails = true;
  await picker
    .getByLabel("画像をアップロード")
    .setInputFiles({ name: "空.png", mimeType: "image/png", buffer: png });
  const retry = picker.getByRole("button", { name: "「空.png」をやり直す" });
  await expect(retry).toBeVisible();
  await picker.getByRole("button", { name: "次へ" }).click();
  await expect(
    picker.getByRole("button", { name: "写真20.png" }),
  ).toBeVisible();
  server.uploadFails = false;
  await retry.click();
  await expect(
    picker.getByRole("button", { name: "空.png", exact: true }),
  ).toBeVisible();
});

test("オフラインで次のページに移ると、読み込めないことを伝え、つながると自動で読み込む", async ({
  page,
}) => {
  const { server, hero, picker } = await openEditor(page);
  server.media = Array.from({ length: 21 }, (_, index) => ({
    ...mediaOf(1, `写真${index}.png`),
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
  }));
  await hero.getByRole("button", { name: "画像を選ぶ" }).click();
  await expect(picker.getByRole("button", { name: "写真0.png" })).toBeVisible();
  await page.context().setOffline(true);
  await picker.getByRole("button", { name: "次へ" }).click();
  await expect(
    picker.getByText(
      "オフラインのため、読み込めません。つながると自動で読み込みます。",
    ),
  ).toBeVisible();
  await page.context().setOffline(false);
  await expect(
    picker.getByRole("button", { name: "写真20.png" }),
  ).toBeVisible();
});

/** 画像を送っている途中のまま、選ぶダイアログを閉じる */
async function startUploading(
  page: Page,
  { server, hero, picker }: Awaited<ReturnType<typeof openEditor>>,
) {
  server.released = false;
  await hero.getByRole("button", { name: "画像を選ぶ" }).click();
  await picker
    .getByLabel("画像をアップロード")
    .setInputFiles({ name: "空.png", mimeType: "image/png", buffer: png });
  await expect(picker.getByText("送っています…")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
}

const uploadingDialog = (page: Page) =>
  page.getByRole("alertdialog", { name: "画像を送っています" });
const collectionsLink = (page: Page) =>
  page.getByRole("link", { name: "コレクション", exact: true });

test("画像を送っている間にほかの画面へ移るときは確認し、保存していない変更があれば、そちらだけを確認する", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await startUploading(page, editor);
  await collectionsLink(page).click();
  await uploadingDialog(page)
    .getByRole("button", { name: "この画面で待つ" })
    .click();
  await expect(uploadingDialog(page)).toHaveCount(0);
  await expect(editor.hero).toBeVisible();

  await page.getByLabel("タイトル").fill("書きかけ");
  await collectionsLink(page).click();
  await page.getByRole("button", { name: "保存せずに移動" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(2);
});

test("画像を送っている間でも、確認して移動でき、移ったあとも送り終える", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await startUploading(page, editor);
  await collectionsLink(page).click();
  await uploadingDialog(page).getByRole("button", { name: "移動する" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(2);
});

test("画像を送っている間でも、作成と削除が済んだあとの移動は止めない", async ({
  page,
}) => {
  const editor = await openEditor(page, "new");
  await startUploading(page, editor);
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page).toHaveURL(new RegExp(`/blogs/${content.id}$`));

  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(2);
  await startUploading(page, editor);
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(3);
});

test("離れるかを聞いている間に作成が済んでも、画像を送っていることを重ねて聞かない", async ({
  page,
}) => {
  const editor = await openEditor(page, "new");
  await startUploading(page, editor);
  await page.getByLabel("タイトル").fill("書きかけ");
  editor.server.settled = false;
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await collectionsLink(page).click();
  const leave = page.getByRole("button", { name: "移動する" });
  await expect(leave).toBeVisible();
  editor.server.settled = true;
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await leave.click();
  await expect(page).toHaveURL(/\/collections$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("画像を送っている間に「戻る」を押し、作成が済んでから残ると、編集の画面に移り、戻ると一覧に着く", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.getByRole("link", { name: "コンテンツの一覧に戻る" }).click();
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await expect(page).toHaveURL(/\/blogs\/new$/);
  await startUploading(page, editor);
  editor.server.settled = false;
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await page.goBack();
  await expect(uploadingDialog(page)).toBeVisible();
  editor.server.settled = true;
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  await uploadingDialog(page)
    .getByRole("button", { name: "この画面で待つ" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/blogs/${content.id}$`));
  await expect(uploadingDialog(page)).toHaveCount(0);
  editor.server.released = true;
  await expect.poll(() => editor.server.media.length).toBe(2);
  await page.goBack();
  await expect(page).toHaveURL(/\/collections\/blogs$/);
});
