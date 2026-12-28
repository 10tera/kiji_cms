import { expect, type Page, type Route, test } from "@playwright/test";

// メディアの一覧・アップロード・削除の画面。管理 API の応答は差し替える（理由は collections.spec.ts）

interface Media {
  id: string;
  filename: string;
  contentType: string;
  width: number;
  height: number;
  file: Buffer;
  usages?: object[];
}

const toJson = ({ file, usages: _, ...media }: Media) => ({
  ...media,
  key: "key",
  size: file.length,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
});

async function serveMedia(page: Page) {
  const server = { media: [] as Media[], maxMediaSize: 10_485_760 };
  // 移った先のコレクションの一覧。差し替えないと 401 になり、ログインのための読み込み直しで送信が中断される
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [] } }),
  );
  await page.route("**/api/settings", (route) =>
    route.fulfill({
      json: { timeZone: "Asia/Tokyo", maxMediaSize: server.maxMediaSize },
    }),
  );
  await page.route("**/api/media?**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const query = new URL(request.url()).searchParams;
      const created = {
        id: `0194a000-0000-7000-8000-0000000000f${server.media.length + 1}`,
        filename: query.get("filename") ?? "",
        contentType: request.headers()["content-type"] ?? "",
        width: Number(query.get("width")),
        height: Number(query.get("height")),
        file: request.postDataBuffer() ?? Buffer.alloc(0),
      };
      server.media.unshift(created);
      await route.fulfill({ status: 201, json: toJson(created) });
      return;
    }
    const number = Number(new URL(request.url()).searchParams.get("page"));
    await route.fulfill({
      json: {
        media: server.media.slice((number - 1) * 20, number * 20).map(toJson),
        totalCount: server.media.length,
        page: number,
        limit: 20,
      },
    });
  });
  await page.route("**/api/media/**", async (route) => {
    const request = route.request();
    const [, id, file] = /media\/([^/]+)(\/file)?$/.exec(request.url()) ?? [];
    const media = server.media.find((item) => item.id === id);
    if (!media) {
      await route.fulfill({
        status: 404,
        json: { error: { code: "not_found", message: "x" } },
      });
    } else if (file) {
      await route.fulfill({ contentType: media.contentType, body: media.file });
    } else if (request.method() === "DELETE" && media.usages) {
      await route.fulfill({
        status: 409,
        json: { error: { code: "media_in_use", message: "x" } },
      });
    } else if (request.method() === "DELETE") {
      server.media = server.media.filter((item) => item !== media);
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({
        json: {
          ...toJson(media),
          usages: media.usages ?? [],
          usageCount: media.usages?.length ?? 0,
        },
      });
    }
  });
  return server;
}

/** 横 200・縦 100 で、右に 90 度回して見せる向き（6）を EXIF に持つ JPEG */
async function createPhoto(page: Page) {
  const jpeg = await page.screenshot({
    type: "jpeg",
    clip: { x: 0, y: 0, width: 200, height: 100 },
  });
  const exif = Buffer.concat([
    Buffer.from([0xff, 0xe1, 0, 34]),
    Buffer.from("Exif\0\0MM"),
    Buffer.from("002a000000080001", "hex"),
    Buffer.from("011200030000000100060000", "hex"),
    Buffer.from("00000000", "hex"),
  ]);
  return Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
}

test("画像を選ぶと、そのまま 1 枚ずつ送り、一覧から開いて削除できる", async ({
  page,
}) => {
  const server = await serveMedia(page);
  await page.goto("/");
  await page.getByRole("link", { name: "メディア" }).click();
  await expect(page.getByText("画像はまだありません")).toBeVisible();

  const photo = await createPhoto(page);
  await page.getByLabel("画像をアップロード").setInputFiles([
    { name: "海.jpg", mimeType: "image/jpeg", buffer: photo },
    { name: "メモ.png", mimeType: "image/png", buffer: Buffer.from("hello") },
  ]);
  await expect(page.getByRole("status")).toHaveText(
    "2 枚中 1 枚を送りました・1 枚は送れませんでした",
  );
  await expect(
    page.getByText("この種類のファイルはアップロードできません。"),
  ).toBeVisible();
  // 幅と高さは、向きを直したあとの、見えるとおりの値を送る
  expect(server.media).toMatchObject([
    { filename: "海.jpg", contentType: "image/jpeg", width: 100, height: 200 },
  ]);
  expect(server.media[0]?.file.equals(photo)).toBe(true);

  await page.getByRole("link", { name: "海.jpg" }).click();
  await expect(page.getByRole("img", { name: "海.jpg" })).toBeVisible();
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText("「海.jpg」を削除しました")).toBeVisible();
  await expect(page).toHaveURL(/\/media$/);
  await expect(page.getByText("画像はまだありません")).toBeVisible();
});

test("一覧を読み込み終える前に送り終えても、送った画像を一覧に出す", async ({
  page,
}) => {
  await serveMedia(page);
  let isSent = false;
  page.on("response", (response) => {
    isSent ||= response.request().method() === "POST";
  });
  // 送り終える前に始まった一覧の取得には、送る前の内容（0 枚）を、送り終えたあとに返す
  await page.route("**/api/media?page=1", async (route) => {
    if (isSent) {
      await route.fallback();
      return;
    }
    await page.getByText("1 枚中 1 枚を送りました").waitFor();
    await route.fulfill({
      json: { media: [], totalCount: 0, page: 1, limit: 20 },
    });
  });
  await page.goto("/media");
  await page.getByLabel("画像をアップロード").setInputFiles({
    name: "海.jpg",
    mimeType: "image/jpeg",
    buffer: await createPhoto(page),
  });
  await expect(page.getByRole("link", { name: "海.jpg" })).toBeVisible();
  // 差し替えの処理が残ったままテストが終わると、失敗になる
  await page.unrouteAll({ behavior: "wait" });
});

test("同時に送るのは 3 枚までで、送っている途中でほかの画面に移るときは確認する", async ({
  page,
}) => {
  const server = await serveMedia(page);
  let sending = 0;
  let released = false;
  await page.route("**/api/media?**", async (route) => {
    if (route.request().method() === "POST") {
      sending += 1;
      await expect.poll(() => released).toBe(true);
    }
    await route.fallback();
  });
  await page.goto("/media");
  const buffer = await createPhoto(page);
  await page.getByLabel("画像をアップロード").setInputFiles(
    ["1", "2", "3", "4"].map((name) => ({
      name: `${name}.jpg`,
      mimeType: "image/jpeg",
      buffer,
    })),
  );
  await expect.poll(() => sending).toBe(3);
  await expect(page.getByText("待っています")).toHaveCount(1);

  const messages: string[] = [];
  page.once("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  await page.getByRole("link", { name: "コレクション" }).click();
  await expect.poll(() => messages).toHaveLength(1);
  await expect(page).toHaveURL(/\/media$/);

  // 移ることを選んでも、送り終えるまでは、タブを閉じるときに確認する
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("link", { name: "コレクション" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  const types: string[] = [];
  page.once("dialog", async (dialog) => {
    types.push(dialog.type());
    await dialog.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => types).toEqual(["beforeunload"]);

  released = true;
  await expect.poll(() => server.media.length).toBe(4);
});

/** 写真のうしろに余分なバイトを足して、決まった大きさにする（写真としては開ける） */
const createPhotoOf = async (page: Page, size: number) => ({
  name: "海.jpg",
  mimeType: "image/jpeg",
  buffer: Buffer.concat([await createPhoto(page)], size),
});

test("設定の上限を超える画像は送らずに断り、開き直すと新しい上限を使う", async ({
  page,
}) => {
  const server = await serveMedia(page);
  server.maxMediaSize = 1_048_576;
  await page.goto("/media");
  await expect(page.getByText(/1 枚 1 MB まで送れます/)).toBeVisible();
  const photo = await createPhotoOf(page, 1_048_577);
  await page.getByLabel("画像をアップロード").setInputFiles(photo);
  await expect(page.getByText("ファイルが大きすぎます。")).toBeVisible();
  expect(server.media).toHaveLength(0);

  server.maxMediaSize = 2_097_152;
  await page.getByRole("link", { name: "コレクション" }).click();
  await page.getByRole("link", { name: "メディア" }).click();
  await expect(page.getByText(/1 枚 2 MB まで送れます/)).toBeVisible();
  await page.getByLabel("画像をアップロード").setInputFiles(photo);
  await expect(page.getByRole("link", { name: "海.jpg" })).toBeVisible();
});

test("設定の上限を読めなければ、案内から省き、大きさの確認をサーバーに任せる", async ({
  page,
}) => {
  await serveMedia(page);
  await page.route("**/api/settings", (route) =>
    route.fulfill({
      status: 403,
      json: { error: { code: "forbidden", message: "x" } },
    }),
  );
  await page.route("**/api/media?filename=**", (route) =>
    route.fulfill({
      status: 413,
      json: { error: { code: "file_too_large", message: "x" } },
    }),
  );
  await page.goto("/media");
  await expect(
    page.getByText("JPEG・PNG・WebP・GIF・AVIF を送れます。"),
  ).toBeVisible();
  const sent = page.waitForRequest(
    (request) => request.method() === "POST" && request.url().includes("media"),
  );
  await page
    .getByLabel("画像をアップロード")
    .setInputFiles(await createPhotoOf(page, 10_485_761));
  await sent;
  await expect(page.getByText("ファイルが大きすぎます。")).toBeVisible();
});

const disconnect = (route: Route) => route.abort("internetdisconnected");

test("通信に失敗した画像は、理由を出し、やり直せる", async ({ page }) => {
  const server = await serveMedia(page);
  await page.goto("/media");
  await expect(page.getByText("画像はまだありません")).toBeVisible();
  // オフラインでも差し替えた応答は返るので、通信も失敗させる
  await page.context().setOffline(true);
  await page.route("**/api/media?**", disconnect);
  await page.getByLabel("画像をアップロード").setInputFiles({
    name: "海.jpg",
    mimeType: "image/jpeg",
    buffer: await createPhoto(page),
  });
  await expect(page.getByText("通信できませんでした。")).toBeVisible();

  await page.unroute("**/api/media?**", disconnect);
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "「海.jpg」をやり直す" }).click();
  await expect(page.getByRole("link", { name: "海.jpg" })).toBeVisible();
  await expect(page.getByText("1 枚中 1 枚を送りました")).toBeVisible();
  expect(server.media).toHaveLength(1);
});

test("オフラインで、まだ開いていない画面に移っても開き、つながると自動で読み込む", async ({
  page,
}) => {
  await serveMedia(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "ダッシュボード" }),
  ).toBeVisible();
  await page.context().setOffline(true);
  await page.getByRole("link", { name: "メディア" }).click();
  await expect(page.getByRole("heading", { name: "メディア" })).toBeVisible();
  await expect(
    page.getByText(
      "オフラインのため、読み込めません。つながると自動で読み込みます。",
    ),
  ).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText("画像はまだありません")).toBeVisible();
});

/** 登録済みの画像を 1 枚置いて、その画面の削除の確認を開く */
async function openDeleteDialog(page: Page) {
  const server = await serveMedia(page);
  const media: Media = {
    id: "0194a000-0000-7000-8000-0000000000f1",
    filename: "海.jpg",
    contentType: "image/jpeg",
    width: 100,
    height: 200,
    file: await createPhoto(page),
  };
  server.media = [media];
  await page.goto("/media");
  await page.getByRole("link", { name: "海.jpg" }).click();
  await page.getByRole("button", { name: "削除" }).click();
  return { server, media };
}

test("ほかの人が先に消していたら、古い内容を見せない", async ({ page }) => {
  const { server } = await openDeleteDialog(page);
  server.media = [];
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByRole("alert")).toContainText("見つかりませんでした。");
  await expect(page.getByRole("img", { name: "海.jpg" })).toHaveCount(0);
});

test("開いている間に使われたら、消さずに、使っているコンテンツを見せる", async ({
  page,
}) => {
  const { media } = await openDeleteDialog(page);
  media.usages = [
    {
      contentId: "0194a000-0000-7000-8000-0000000000d1",
      slug: "hello",
      collection: { name: "blogs", label: "ブログ" },
    },
  ];
  const submit = page.getByRole("button", { name: "削除する" });
  await submit.click();
  await expect(page.getByRole("alert")).toContainText(
    "コンテンツで使われているため、削除できません。",
  );
  await expect(submit).toBeDisabled();
  await page.getByRole("button", { name: "キャンセル" }).click();
  await expect(page.getByRole("link", { name: "ブログ：hello" })).toBeVisible();
  await expect(page.getByRole("button", { name: "削除" })).toHaveCount(0);
});

/** 削除の応答を待たせたまま別の画面に移り、移ったあとで応答を返す */
async function leaveWhileDeleting(page: Page) {
  let released = false;
  await page.route("**/api/media/**", async (route) => {
    if (route.request().method() === "DELETE") {
      await expect.poll(() => released).toBe(true);
    }
    await route.fallback();
  });
  await page.getByRole("button", { name: "削除する" }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/media$/);
  await page.getByRole("link", { name: "コレクション" }).click();
  await expect(page).toHaveURL(/\/collections$/);
  released = true;
}

test("削除を待つ間に別の画面に移ったら、終わっても引き戻さない", async ({
  page,
}) => {
  const { server } = await openDeleteDialog(page);
  await leaveWhileDeleting(page);
  await expect(page.getByText("「海.jpg」を削除しました")).toBeVisible();
  expect(server.media).toEqual([]);
  await expect(page).toHaveURL(/\/collections$/);
});

test("別の画面に移ったあとで削除に失敗したら、移った先で伝える", async ({
  page,
}) => {
  const { media } = await openDeleteDialog(page);
  media.usages = [];
  await leaveWhileDeleting(page);
  await expect(
    page.getByText("「海.jpg」を削除できなかった可能性があります。"),
  ).toBeVisible();
});

const manyMedia = (count: number) =>
  Array.from({ length: count }, (_, index): Media => ({
    id: `0194a000-0000-7000-8000-0000000001${String(index).padStart(2, "0")}`,
    filename: `写真${index}.jpg`,
    contentType: "image/jpeg",
    width: 100,
    height: 200,
    file: Buffer.alloc(0),
  }));

test("最後のページの唯一の画像を消したあと、「戻る」でそのページを開くと、画像のある最後のページに移る", async ({
  page,
}) => {
  const server = await serveMedia(page);
  server.media = manyMedia(41);
  await page.goto("/media?page=3");
  await page.getByRole("link", { name: "写真40.jpg" }).click();
  await page.getByRole("button", { name: "削除" }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/media$/);
  await expect(page.getByText("1 / 2 ページ（全 40 件）")).toBeVisible();

  // 消した画像の画面を通って、開いていた 3 ページ目に戻る
  await page.goBack();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/media\?page=2$/);
  await expect(page.getByText("2 / 2 ページ（全 40 件）")).toBeVisible();
  await expect(page.getByRole("link", { name: "写真39.jpg" })).toBeVisible();
});

test("なくなったページの取り直しに失敗したら、前の件数で移らずに理由を出し、やり直せる", async ({
  page,
}) => {
  const server = await serveMedia(page);
  const all = manyMedia(41);
  server.media = all;
  // 履歴を 3 → 2 → 3 ページ目にする
  await page.goto("/media?page=3");
  await page.getByRole("button", { name: "前へ" }).click();
  await expect(page.getByText("2 / 3 ページ（全 41 件）")).toBeVisible();
  await page.getByRole("button", { name: "次へ" }).click();
  await expect(page.getByText("3 / 3 ページ（全 41 件）")).toBeVisible();

  // ほかの人が 1 枚消したあとで、最初の 3 ページ目に戻ると、2 ページ目に移る
  await page.goBack();
  await expect(page.getByText("2 / 3 ページ（全 41 件）")).toBeVisible();
  server.media = all.slice(0, 40);
  await page.goBack();
  await expect(page.getByText("2 / 2 ページ（全 40 件）")).toBeVisible();

  // また 41 枚に増えたのに、取り直しに失敗した
  server.media = all;
  const listing = "**/api/media?page=3";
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

test("URL の ID がメディアの ID の形でなければ、「見つからない」と出す", async ({
  page,
}) => {
  await page.goto("/media/unknown");
  await expect(page.getByText("ページが見つかりません")).toBeVisible();
});
