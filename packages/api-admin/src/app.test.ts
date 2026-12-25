import type { Auth, Editor } from "@kiji/core";
import type { Adapters } from "@kiji/core/admin";
import { describe, expect, it, vi } from "vitest";
import { createAdminApp } from "./app";

const editor: Editor = { id: "editor-1", email: "editor@example.com" };

// 認証のテストでは Auth 以外を使わないので、ほかのアダプタは呼ばれたら失敗するようにしておく
const unused = (name: string) => () => {
  throw new Error(`${name} はこのテストでは使わない`);
};

function createAdapters(auth: Auth): Adapters {
  return {
    auth,
    // まだリポジトリがないので空の束
    repositories: {},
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

describe("createAdminApp", () => {
  it("編集者を特定できないリクエストは 401 にする", async () => {
    const app = createAdminApp(
      createAdapters({ authenticate: async () => null }),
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

  it("編集者を特定できたら、後ろのルートに進む", async () => {
    const app = createAdminApp(
      createAdapters({ authenticate: async () => editor }),
    );
    app.get("/whoami", (c) => c.json(c.get("editor")));

    const res = await app.request("/api/whoami");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(editor);
  });

  it("認証にはリクエストそのものを渡す", async () => {
    const authenticate = vi.fn<Auth["authenticate"]>(async () => null);
    const app = createAdminApp(createAdapters({ authenticate }));

    await app.request("/api/anything", {
      headers: { "Cf-Access-Jwt-Assertion": "token" },
    });

    expect(authenticate).toHaveBeenCalledOnce();
    expect(
      authenticate.mock.calls[0]?.[0].headers.get("Cf-Access-Jwt-Assertion"),
    ).toBe("token");
  });

  it("/api の外のパスはアプリの対象外（管理画面の静的アセットに任せる）", async () => {
    const authenticate = vi.fn<Auth["authenticate"]>(async () => editor);
    const app = createAdminApp(createAdapters({ authenticate }));

    const res = await app.request("/index.html");

    expect(res.status).toBe(404);
    expect(authenticate).not.toHaveBeenCalled();
  });
});
