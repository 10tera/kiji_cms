import { expect, type Page, test } from "@playwright/test";

// ルートと取得・書き込みがつながっていることを見る。管理 API の応答は差し替える（collections.spec.ts と同じ理由）
const KEY = "kiji_abcdefghjkmnpqrstuvwxyz23456789abcdefgh";

const noop = () => {};

const oldKey = {
  id: "0194a000-0000-7000-8000-0000000000a1",
  name: "前のサイト用",
  keyPrefix: "kiji_23456789",
  createdAt: "2026-12-24T00:00:00.000Z",
  revokedAt: null,
};

async function mockApiKeys(page: Page) {
  let apiKeys: object[] = [oldKey];
  await page.route("**/api/collections", (route) =>
    route.fulfill({ json: { collections: [] } }),
  );
  await page.route("**/api/api-keys", async (route) => {
    if (route.request().method() === "POST") {
      const created = {
        ...route.request().postDataJSON(),
        id: "0194a000-0000-7000-8000-0000000000a2",
        keyPrefix: "kiji_abcdefgh",
        createdAt: "2026-12-25T00:00:00.000Z",
        revokedAt: null,
      };
      apiKeys = [created, ...apiKeys];
      await route.fulfill({ status: 201, json: { ...created, key: KEY } });
      return;
    }
    await route.fulfill({ json: { apiKeys } });
  });
}

async function issue(page: Page) {
  await page.getByRole("button", { name: "API キーを発行" }).click();
  await page.getByLabel("名前").fill("本番サイト用");
  await page.getByRole("button", { name: "発行", exact: true }).click();
  await expect(page.getByText(KEY)).toBeVisible();
}

test("ヘッダーから API キーの画面を開き、発行した値をコピーできる", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockApiKeys(page);
  await page.goto("/");
  await page.getByRole("link", { name: "API キー" }).click();
  await expect(page).toHaveURL(/\/settings\/api-keys$/);
  await expect(
    page.getByRole("row", { name: /^前のサイト用 kiji_23456789… 有効/ }),
  ).toBeVisible();

  await issue(page);
  await page.getByRole("button", { name: "コピー" }).click();
  await expect(page.getByText("コピーしました")).toBeVisible();
  expect(await page.evaluate("navigator.clipboard.readText()")).toBe(KEY);

  await page.getByRole("button", { name: "保管したので閉じる" }).click();
  await expect(page.getByText(KEY)).toBeHidden();
  await expect(
    page.getByRole("row", { name: /^本番サイト用 kiji_abcdefgh… 有効/ }),
  ).toBeVisible();
});

test("発行した値を見せている間に「戻る」と、離れる前に確認する", async ({
  page,
}) => {
  await mockApiKeys(page);
  await page.goto("/collections");
  await page.getByRole("link", { name: "API キー" }).click();
  await issue(page);

  // タブを閉じるときは、ブラウザの確認を出す
  const closing = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const beforeUnload = await closing;
  expect(beforeUnload.type()).toBe("beforeunload");
  await beforeUnload.dismiss();
  await expect(page.getByText(KEY)).toBeVisible();

  const messages: string[] = [];
  let leave = false;
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await (leave ? dialog.accept() : dialog.dismiss());
  });
  await page.evaluate("history.back()");
  await expect.poll(() => messages.length).toBe(1);
  expect(messages[0]).toContain("二度と表示できません");
  await expect(page).toHaveURL(/\/settings\/api-keys$/);
  await expect(page.getByText(KEY)).toBeVisible();

  leave = true;
  await page.evaluate("history.back()");
  await expect(page).toHaveURL(/\/collections$/);
  await expect(page.getByText(KEY)).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  // 分かった上で離れたので、値を失ったことは伝えない。通知は画面が消えたあとに出るので、少し待って確かめる
  await page.waitForTimeout(300);
  await expect(page.getByText(/画面を離れたため/)).toBeHidden();
});

/** 発行の応答を、`release` を呼ぶまで止めておく。`abort` なら、応答を返さずに失敗させる */
async function holdIssue(page: Page, result: "succeed" | "abort") {
  let release = noop;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/api-keys", async (route) => {
    if (route.request().method() === "POST") {
      await waiting;
      if (result === "abort") {
        await route.abort();
        return;
      }
    }
    await route.fallback();
  });
  return () => release();
}

async function startIssuing(page: Page) {
  await page.getByRole("button", { name: "API キーを発行" }).click();
  await page.getByLabel("名前").fill("本番サイト用");
  await page.getByRole("button", { name: "発行", exact: true }).click();
}

test("発行している途中で離れたら、値を表示できないことを伝え、戻った一覧にも出す", async ({
  page,
}) => {
  await mockApiKeys(page);
  const release = await holdIssue(page, "succeed");
  await page.goto("/collections");
  await page.getByRole("link", { name: "API キー" }).click();
  await startIssuing(page);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.evaluate("history.back()");
  await expect(page).toHaveURL(/\/collections$/);
  // 応答の前に戻ってくる
  await page.getByRole("link", { name: "API キー" }).click();
  await expect(page.getByRole("row", { name: /前のサイト用/ })).toBeVisible();
  release();
  await expect(
    page.getByText(/「本番サイト用」を発行しましたが、画面を離れたため/),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /本番サイト用/ })).toBeVisible();
});

/**
 * コレクションの一覧から API キーの画面を開き、読み込み直して、一覧の画面のコードをまだ読んでいない状態にする。
 * 一覧に戻ろうとしても、`load` を呼ぶまで API キーの画面が残る
 */
async function openWithSlowCollections(page: Page) {
  await page.goto("/collections");
  await page.getByRole("link", { name: "API キー" }).click();
  await expect(page.getByRole("row", { name: /前のサイト用/ })).toBeVisible();
  const code = /routes\/collections\/index\.tsx\?.*split/;
  let load = noop;
  const waiting = new Promise<void>((resolve) => {
    load = resolve;
  });
  await page.route(code, async (route) => {
    await waiting;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByRole("row", { name: /前のサイト用/ })).toBeVisible();
  return { requested: page.waitForRequest(code), load: () => load() };
}

test("離れると答えたあと、移る前に発行できても、値を表示できないことを伝える", async ({
  page,
}) => {
  await mockApiKeys(page);
  const release = await holdIssue(page, "succeed");
  const { requested, load } = await openWithSlowCollections(page);
  await startIssuing(page);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.evaluate("history.back()");
  await requested;
  release();
  await expect(
    page.getByText(/「本番サイト用」を発行しましたが、画面を離れたため/),
  ).toBeVisible();
  await expect(page.getByText(KEY)).toBeHidden();
  load();
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
});

test("発行の前に始めた移動が、値を見せている間に終わったら、値を失ったことを伝える", async ({
  page,
}) => {
  await mockApiKeys(page);
  const { requested, load } = await openWithSlowCollections(page);
  await page.getByRole("link", { name: "コレクション" }).click();
  await requested;
  await issue(page);

  load();
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  await expect(
    page.getByText(/「本番サイト用」を発行しましたが、画面を離れたため/),
  ).toBeVisible();
});

test("発行している途中で離れたあとに応答を受け取れなかったら、確かめるよう伝える", async ({
  page,
}) => {
  await mockApiKeys(page);
  const release = await holdIssue(page, "abort");
  await page.goto("/collections");
  await page.getByRole("link", { name: "API キー" }).click();
  await startIssuing(page);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.evaluate("history.back()");
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  release();
  await expect(
    page.getByText(/「本番サイト用」を発行できたかどうかを確かめられません/),
  ).toBeVisible();
});

test("発行の前に始まった一覧の取得が 401 になっても、値を失わない", async ({
  page,
}) => {
  await mockApiKeys(page);
  let respond = noop;
  const waiting = new Promise<void>((resolve) => {
    respond = resolve;
  });
  await page.route("**/api/api-keys", async (route) => {
    if (route.request().method() === "POST") {
      await route.fallback();
      return;
    }
    await waiting;
    // 取り消されたリクエストには応答できないので、失敗は無視する
    await route
      .fulfill({
        status: 401,
        json: { error: { code: "unauthenticated", message: "x", details: {} } },
      })
      .catch(noop);
  });
  let asked = false;
  page.on("dialog", async (dialog) => {
    asked = true;
    await dialog.dismiss();
  });
  await page.goto("/settings/api-keys");
  await issue(page);
  respond();
  await page.waitForTimeout(300);
  expect(asked).toBe(false);
  await expect(page.getByText(KEY)).toBeVisible();
});

test("値を見せている間は一覧を取り直さず、閉じたら取り直す", async ({
  page,
}) => {
  await mockApiKeys(page);
  let listRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && request.url().endsWith("/api/api-keys")) {
      listRequests += 1;
    }
  });
  await page.goto("/settings/api-keys");
  await expect(page.getByRole("row", { name: /前のサイト用/ })).toBeVisible();
  // 開発サーバーの StrictMode では最初の取得が 2 回になることがあるので、発行の前からの増え方で見る
  const before = listRequests;
  await issue(page);
  // 取り直すなら発行の直後に始まる。値が出てから少し待っても、増えていないことを確かめる
  await page.waitForTimeout(300);
  expect(listRequests).toBe(before);

  await page.getByRole("button", { name: "保管したので閉じる" }).click();
  await expect(page.getByRole("row", { name: /本番サイト用/ })).toBeVisible();
  expect(listRequests).toBe(before + 1);
});

test("発行の応答を受け取れなくても、増えたキーが一覧に出る", async ({
  page,
}) => {
  await mockApiKeys(page);
  let failed = false;
  await page.route("**/api/api-keys", async (route) => {
    if (route.request().method() === "POST") {
      failed = true;
      await route.abort();
      return;
    }
    await (failed
      ? route.fulfill({
          json: { apiKeys: [{ ...oldKey, name: "本番サイト用" }] },
        })
      : route.fallback());
  });
  await page.goto("/settings/api-keys");
  await page.getByRole("button", { name: "API キーを発行" }).click();
  await page.getByLabel("名前").fill("本番サイト用");
  await page.getByRole("button", { name: "発行", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("ページを読み込み直して");
  await page.getByRole("button", { name: "キャンセル" }).click();
  await expect(page.getByRole("row", { name: /本番サイト用/ })).toBeVisible();
});

test("失効させると、取り直しが終わらなくても失効済みになる", async ({
  page,
}) => {
  const deletions: string[] = [];
  await page.route("**/api/api-keys", async (route) => {
    // 失効させたあとの取り直しには応答しない
    if (deletions.length === 0) {
      await route.fulfill({ json: { apiKeys: [oldKey] } });
    }
  });
  await page.route("**/api/api-keys/*", async (route) => {
    deletions.push(`${route.request().method()} ${route.request().url()}`);
    await route.fulfill({ status: 204 });
  });
  await page.goto("/settings/api-keys");
  await page
    .getByRole("button", { name: "「前のサイト用」（kiji_23456789…）を失効" })
    .click();
  await page.getByRole("button", { name: "失効させる" }).click();

  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(
    page.getByRole("row", { name: "前のサイト用 kiji_23456789… 失効済み" }),
  ).toBeVisible();
  expect(deletions).toEqual([
    expect.stringMatching(/^DELETE .*\/api\/api-keys\/0194a000-.*a1$/),
  ]);
  await expect(
    page.getByRole("heading", { level: 1, name: "API キー" }),
  ).toBeFocused();
});

test("失効の途中で離れたあとに失敗したら、状態を確かめるよう伝える", async ({
  page,
}) => {
  await mockApiKeys(page);
  let respond = noop;
  const waiting = new Promise<void>((resolve) => {
    respond = resolve;
  });
  await page.route("**/api/api-keys/*", async (route) => {
    await waiting;
    await route.abort();
  });
  await page.goto("/collections");
  await page.getByRole("link", { name: "API キー" }).click();
  await page.getByRole("button", { name: /「前のサイト用」.*を失効/ }).click();
  await page.getByRole("button", { name: "失効させる" }).click();
  await page.evaluate("history.back()");
  await expect(
    page.getByRole("heading", { level: 1, name: "コレクション" }),
  ).toBeVisible();
  respond();
  await expect(
    page.getByText(/「前のサイト用」を失効できたかどうかを確かめられません/),
  ).toBeVisible();
});
