import type { Auth, AuthIdentity, EditorRole } from "@kiji/core";
import type { Adapters } from "@kiji/core/admin";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAdminApp } from "./app";
import { createTestAdminApp, TEST_NOW, type TestAdminApp } from "./testing";

const identity: AuthIdentity = {
  authId: "user-1",
  email: "editor@example.com",
};

// 認証できないときのテストでは Auth 以外を使わないので、ほかのアダプタは呼ばれたら失敗するようにしておく
const unused = (name: string) => () => {
  throw new Error(`${name} はこのテストでは使わない`);
};

function createAdaptersWithAuthOnly(auth: Auth): Adapters {
  return {
    auth,
    repositories: {
      apiKeys: {
        list: unused("apiKeys.list"),
        insert: unused("apiKeys.insert"),
        revoke: unused("apiKeys.revoke"),
      },
      editors: {
        findByAuthId: unused("editors.findByAuthId"),
        insertIfAbsent: unused("editors.insertIfAbsent"),
        updateEmail: unused("editors.updateEmail"),
      },
      collections: {
        list: unused("collections.list"),
        findByName: unused("collections.findByName"),
        insert: unused("collections.insert"),
        update: unused("collections.update"),
        delete: unused("collections.delete"),
      },
      contents: {
        list: unused("contents.list"),
        findById: unused("contents.findById"),
        insert: unused("contents.insert"),
        update: unused("contents.update"),
        publish: unused("contents.publish"),
        updateSlug: unused("contents.updateSlug"),
        delete: unused("contents.delete"),
      },
      media: {
        list: unused("media.list"),
        findById: unused("media.findById"),
        listUsages: unused("media.listUsages"),
        insert: unused("media.insert"),
        delete: unused("media.delete"),
      },
      settings: {
        getDefaultLocale: unused("settings.getDefaultLocale"),
        getTimeZone: unused("settings.getTimeZone"),
        getMaxMediaSize: unused("settings.getMaxMediaSize"),
        setMaxMediaSize: unused("settings.setMaxMediaSize"),
      },
    },
    storage: {
      put: unused("storage.put"),
      get: unused("storage.get"),
      delete: unused("storage.delete"),
    },
    cache: {
      get: unused("cache.get"),
      put: unused("cache.put"),
      delete: unused("cache.delete"),
    },
    clock: { now: unused("clock.now") },
  };
}

describe("createAdminApp: 認証", () => {
  it("編集者を特定できないリクエストは 401 にする（DB は引かない）", async () => {
    const app = createAdminApp(
      createAdaptersWithAuthOnly({ authenticate: async () => null }),
    );

    const res = await app.request("/api/anything");

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: "unauthenticated",
        message: "Authentication required.",
        details: {},
      },
    });
  });

  it("認証にはリクエストそのものを渡す", async () => {
    const authenticate = vi.fn<Auth["authenticate"]>(async () => null);
    const app = createAdminApp(createAdaptersWithAuthOnly({ authenticate }));

    await app.request("/api/anything", {
      headers: { "Cf-Access-Jwt-Assertion": "token" },
    });

    expect(authenticate).toHaveBeenCalledOnce();
    expect(
      authenticate.mock.calls[0]?.[0].headers.get("Cf-Access-Jwt-Assertion"),
    ).toBe("token");
  });

  it("/api の外のパスはアプリの対象外（管理画面の静的アセットに任せる）", async () => {
    const authenticate = vi.fn<Auth["authenticate"]>(async () => identity);
    const app = createAdminApp(createAdaptersWithAuthOnly({ authenticate }));

    const res = await app.request("/index.html");

    expect(res.status).toBe(404);
    expect(authenticate).not.toHaveBeenCalled();
  });
});

// 認証できたあとの編集者の登録（ADR 0025）。リポジトリは本物（メモリ上の libSQL）を使う
describe("createAdminApp: 編集者の登録", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    vi.restoreAllMocks();
    opened?.close();
    opened = undefined;
  });

  /** 後ろのルートに渡った編集者を JSON にしたもの（日時は文字列になる） */
  interface EditorJson {
    id: string;
    authId: string;
    email: string;
    role: EditorRole;
    createdAt: string;
  }

  /** 認証の結果を、テストの途中で変えられるようにしたアプリ */
  async function open() {
    let current = identity;
    opened = await createTestAdminApp({
      auth: { authenticate: async () => current },
    });
    const { app, adapters } = opened;
    app.get("/whoami", (c) => c.json(c.get("editor")));
    return {
      app,
      adapters,
      signInAs: (next: AuthIdentity) => {
        current = next;
      },
      whoami: async (): Promise<EditorJson> => {
        const res = await app.request("/api/whoami");
        expect(res.status).toBe(200);
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 直前のルートが c.get("editor") をそのまま返す
        return (await res.json()) as EditorJson;
      },
    };
  }

  it("初めてのリクエストで編集者を登録し、DB の編集者（UUID v7 の id・管理者の役割）を後ろのルートに渡す", async () => {
    const { adapters, whoami } = await open();

    const editor = await whoami();

    expect(editor).toEqual({
      id: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      ),
      authId: "user-1",
      email: "editor@example.com",
      // MVP では全員が管理者（ADR 0020）
      role: "admin",
      createdAt: TEST_NOW.toString(),
    });
    expect(
      (await adapters.repositories.editors.findByAuthId("user-1"))?.id,
    ).toBe(editor.id);
  });

  it("2 回目からは登録済みの編集者を渡す（作り直さない）", async () => {
    const { adapters, whoami } = await open();
    const first = await whoami();
    const insertIfAbsent = vi.spyOn(
      adapters.repositories.editors,
      "insertIfAbsent",
    );

    const second = await whoami();

    expect(second).toEqual(first);
    expect(insertIfAbsent).not.toHaveBeenCalled();
  });

  it("メールアドレスが変わっていたら更新する（id は変わらない）", async () => {
    const { adapters, signInAs, whoami } = await open();
    const first = await whoami();

    signInAs({ ...identity, email: "renamed@example.com" });
    const second = await whoami();

    expect(second).toEqual({ ...first, email: "renamed@example.com" });
    expect(
      (await adapters.repositories.editors.findByAuthId("user-1"))?.email,
    ).toBe("renamed@example.com");
  });

  it("メールアドレスが同じなら書き込まない", async () => {
    const { adapters, whoami } = await open();
    await whoami();
    const updateEmail = vi.spyOn(adapters.repositories.editors, "updateEmail");

    await whoami();

    expect(updateEmail).not.toHaveBeenCalled();
  });

  it("同じ人の初めてのリクエストが同時に来ても、編集者は 1 人で、どちらにも同じ編集者を渡す", async () => {
    const { adapters, whoami } = await open();
    const insertIfAbsent = vi.spyOn(
      adapters.repositories.editors,
      "insertIfAbsent",
    );

    const [a, b] = await Promise.all([whoami(), whoami()]);

    // 両方が「いない」と判断して登録しようとした（衝突を無視して引き直す道を通った）ことを確かめる
    expect(insertIfAbsent).toHaveBeenCalledTimes(2);
    expect(a).toEqual(b);
  });

  it("登録した直後に引けなければ、障害として 500 にする（認証を素通りしない）", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, adapters } = await open();
    vi.spyOn(adapters.repositories.editors, "findByAuthId").mockResolvedValue(
      null,
    );

    const res = await app.request("/api/whoami");

    expect(res.status).toBe(500);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain("編集者を登録したのに引けませんでした");
    expect(logged).not.toMatch(/user-1|editor@example\.com/);
  });

  it("DB の障害は internal_error の 500 にし、認証の情報とクエリ文字列をログに残さない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, close } = await createTestAdminApp({
      auth: { authenticate: async () => identity },
    });
    close();

    const res = await app.request("/api/me?q=secret");

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: {
        code: "internal_error",
        message: "An unexpected error occurred.",
        details: {},
      },
    });
    expect(log).toHaveBeenCalledOnce();
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('"path":"/api/me"');
    expect(logged).toMatch(/Failed query: select .*editors/);
    expect(logged).not.toMatch(/user-1|secret/);
  });

  it("別の人は別の編集者として登録する", async () => {
    const { signInAs, whoami } = await open();
    const first = await whoami();

    signInAs({ authId: "user-2", email: "other@example.com" });
    const second = await whoami();

    expect(second.id).not.toBe(first.id);
    expect(second.authId).toBe("user-2");
  });
});
