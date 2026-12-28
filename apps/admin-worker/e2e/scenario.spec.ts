import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";

// 「スキーマを定義する → 入稿する → 公開する → 公開 API で取る」の流れ（ADR 0019）。ほかの E2E と違って API の応答を差し替えず、
// admin-worker・public-worker と、2 つが共有するローカルの D1・R2 を通す（用意は playwright.config.ts）。
// 細かい場合分けは API のテストとストーリーで確かめるので、ここには足さない

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function createCollection(
  page: Page,
  { name, label, kind }: { name: string; label: string; kind: string },
) {
  await page.goto("/collections");
  await page.getByRole("button", { name: "コレクションを作成" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill(label);
  await dialog.getByLabel("名前", { exact: true }).fill(name);
  await dialog.getByLabel("形式").click();
  await page.getByRole("option", { name: kind }).click();
  await dialog.getByRole("button", { name: "作成", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: `「${label}」のフィールド` }).click();
  await expect(
    page.getByRole("heading", { name: `「${label}」のフィールド` }),
  ).toBeVisible();
}

async function addField(
  page: Page,
  { id, label, type }: { id: string; label: string; type: string },
) {
  await page.getByRole("button", { name: "フィールドを追加" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("表示名").fill(label);
  await dialog.getByLabel("ID", { exact: true }).fill(id);
  await dialog.getByRole("combobox", { name: "種類" }).click();
  await page.getByRole("option", { name: type, exact: true }).click();
  await dialog.getByRole("button", { name: "追加", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: id, exact: true })).toBeVisible();
}

async function openContents(page: Page, label: string) {
  await page.getByRole("link", { name: "コレクションの一覧に戻る" }).click();
  await page.getByRole("link", { name: `「${label}」のコンテンツ` }).click();
}

const publish = (page: Page) =>
  page.getByRole("button", { name: "公開", exact: true }).click();

/** API キーを発行し、そのキーで公開 API を呼ぶ関数を返す */
async function connectPublicApi(
  page: Page,
  request: APIRequestContext,
  keyName: string,
) {
  await page.goto("/settings/api-keys");
  await page.getByRole("button", { name: "API キーを発行" }).click();
  await page.getByLabel("名前").fill(keyName);
  await page.getByRole("button", { name: "発行", exact: true }).click();
  const key = await page.getByText(/^kiji_[a-z0-9]{20,}$/).textContent();
  await page.getByRole("button", { name: "保管したので閉じる" }).click();
  return (path: string) =>
    request.get(publicApiUrl(path), {
      headers: { Authorization: `Bearer ${key}` },
    });
}

const publicApiUrl = (path: string) =>
  `${test.info().config.metadata.publicApiUrl}${path}`;

/** 同じテストを繰り返し流しても（再試行・--repeat-each）、前の回のものとぶつからない名前にする */
const unique = (name: string) =>
  `${name}-${test.info().repeatEachIndex}-${test.info().retry}`;

test("リスト形式のスキーマを作って入稿し、公開したものだけを公開 API で取れる", async ({
  page,
  request,
}) => {
  const name = unique("blogs");
  const label = unique("ブログ");
  await createCollection(page, { name, label, kind: "リスト形式" });
  await addField(page, { id: "title", label: "タイトル", type: "テキスト" });
  await addField(page, { id: "cover", label: "画像", type: "画像" });
  await addField(page, { id: "startsAt", label: "開始日時", type: "日時" });

  await openContents(page, label);
  await page.getByRole("link", { name: "コンテンツを作成" }).click();
  await page.getByLabel("スラッグ").fill("hello");
  await page.getByLabel("タイトル").fill("はじめまして");
  await page.getByRole("button", { name: "画像を選ぶ" }).click();
  const picker = page.getByRole("dialog", { name: "画像を選ぶ" });
  const filename = `${unique("海")}.png`;
  await picker
    .getByLabel("画像をアップロード")
    .setInputFiles({ name: filename, mimeType: "image/png", buffer: png });
  await picker.getByRole("button", { name: filename }).click();
  await page.getByLabel("代替テキスト").fill("海の写真");
  await page.getByLabel("開始日時").fill("2026-12-24T12:00");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("下書きを保存しました")).toBeVisible();
  // 編集の画面に移るのを待つ
  await expect(page.getByRole("button", { name: "削除" })).toBeVisible();
  const editUrl = page.url();

  // 下書きは、公開するまで取れない
  const get = await connectPublicApi(page, request, unique("サイト用"));
  const list = `/v1/${name}`;
  expect((await request.get(publicApiUrl(list))).status()).toBe(401);
  expect((await get(`${list}/hello`)).status()).toBe(404);
  expect(await (await get(list)).json()).toMatchObject({
    contents: [],
    totalCount: 0,
  });

  await page.goto(editUrl);
  await publish(page);
  await expect(page.getByText("公開しました")).toBeVisible();
  const published = {
    slug: "hello",
    title: "はじめまして",
    cover: { alt: "海の写真", width: 1, height: 1 },
    // 既定のタイムゾーン（Asia/Tokyo）で入れたものが、UTC で返る
    startsAt: "2026-12-24T03:00:00.000Z",
  };
  const content = await (await get(`${list}/hello`)).json();
  expect(content).toMatchObject(published);
  expect(await (await get(list)).json()).toMatchObject({
    contents: [published],
    totalCount: 1,
  });
  // 画像は API キーなしで取れる
  const image = await request.get(
    new URL(content.cover.url, publicApiUrl("/")).href,
  );
  expect(image.headers()["content-type"]).toBe("image/png");
  expect((await image.body()).equals(png)).toBe(true);

  // 公開したあとの下書きも、公開し直すまで出ない
  await page.getByLabel("タイトル").fill("書きかけ");
  await page.getByRole("button", { name: "下書きを保存" }).click();
  await expect(page.getByText("公開中（下書きあり）")).toBeVisible();
  expect(await (await get(`${list}/hello`)).json()).toMatchObject(published);

  // スラッグの変更はすぐ反映され、書きかけは出ない。古いスラッグは 404 になる
  await page.getByRole("button", { name: "スラッグを変更" }).click();
  const slugDialog = page.getByRole("dialog", { name: "スラッグを変更" });
  await slugDialog.getByLabel("スラッグ").fill("renamed");
  await slugDialog.getByRole("button", { name: "変更する" }).click();
  await expect(page.getByText("スラッグを変更しました")).toBeVisible();
  expect((await get(`${list}/hello`)).status()).toBe(404);
  expect(await (await get(`${list}/renamed`)).json()).toMatchObject({
    ...published,
    slug: "renamed",
  });
});

test("オブジェクト形式のスキーマを作って公開すると、公開 API がその 1 件を直接返す", async ({
  page,
  request,
}) => {
  const name = unique("site");
  const label = unique("サイトの設定");
  await createCollection(page, { name, label, kind: "オブジェクト形式" });
  await addField(page, { id: "title", label: "サイト名", type: "テキスト" });
  await openContents(page, label);
  await page.getByLabel("サイト名").fill("kiji のブログ");
  await publish(page);
  await expect(page.getByText("公開しました")).toBeVisible();

  const get = await connectPublicApi(page, request, unique("設定用"));
  const response = await get(`/v1/${name}`);
  expect(await response.json()).toMatchObject({
    slug: null,
    title: "kiji のブログ",
  });
});
