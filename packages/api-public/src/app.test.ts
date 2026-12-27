import { hashApiKey } from "@kiji/core";
import type { PublicAdapters } from "@kiji/core/public";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPublicApp } from "./app";
import { createTestPublicApp, TEST_NOW, type TestPublicApp } from "./testing";

// このテストではアダプタを使わないので、呼ばれたら失敗するようにしておく
const unused = (name: string) => () => {
  throw new Error(`${name} はこのテストでは使わない`);
};

function createAdapters(): PublicAdapters {
  return {
    auth: { authenticate: unused("auth.authenticate") },
    // どのキーも有効とみなす（照合そのものは下の「API キーの認証」で、本物の DB を使って確かめる）
    repositories: {
      apiKeys: { isActive: async () => true },
      collections: { findByName: unused("collections.findByName") },
      contents: {
        findPublished: unused("contents.findPublished"),
        listPublished: unused("contents.listPublished"),
      },
      settings: { getDefaultLocale: unused("settings.getDefaultLocale") },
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

// テスト用のルートは、記事の URL（`/:collection/:slug`）に当たらない深さに置く
const headers = { Authorization: "Bearer kiji_test" };

describe("createPublicApp", () => {
  it("GET は後ろのルートに進む", async () => {
    const app = createPublicApp(createAdapters());
    app.get("/test/a/ping", (c) => c.text("pong"));

    const res = await app.request("/v1/test/a/ping", { headers });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("pong");
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "%s は、ルートがあっても 405 にする（読み取り専用）",
    async (method) => {
      const app = createPublicApp(createAdapters());
      app.on(method, "/items", (c) => c.text("書き込みのルートには届かない"));

      const res = await app.request("/v1/items", { method });

      expect(res.status).toBe(405);
      expect(res.headers.get("Allow")).toBe("GET, HEAD, OPTIONS");
    },
  );

  it("HEAD は GET のルートに進み、本文を返さない", async () => {
    const app = createPublicApp(createAdapters());
    app.get("/test/a/ping", (c) => c.text("pong"));

    const res = await app.request("/v1/test/a/ping", {
      method: "HEAD",
      headers,
    });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  it("OPTIONS は 405 にせず後ろに進む（CORS のプリフライトのため）", async () => {
    const app = createPublicApp(createAdapters());
    app.options("/test/a/ping", (c) => c.body(null, 204));

    const res = await app.request("/v1/test/a/ping", {
      method: "OPTIONS",
      headers,
    });

    expect(res.status).toBe(204);
  });

  it("/v1 の外のパスはアプリの対象外", async () => {
    const app = createPublicApp(createAdapters());

    const res = await app.request("/other");

    expect(res.status).toBe(404);
  });
});

describe("API キーの認証", () => {
  let opened: TestPublicApp;

  beforeEach(async () => {
    opened = await createTestPublicApp();
    opened.app.get("/test/a/ping", (c) => c.text("pong"));
  });

  afterEach(() => {
    opened.close();
  });

  const request = (authorization?: string, path = "/v1/test/a/ping") =>
    opened.app.request(path, {
      headers: authorization === undefined ? {} : { authorization },
    });

  it("有効なキーなら後ろのルートに進む（方式の名前の大文字と小文字は区別しない）", async () => {
    const key = await opened.insertApiKey();

    expect((await request(`Bearer ${key}`)).status).toBe(200);
    expect((await request(`bearer ${key}`)).status).toBe(200);
  });

  it("キーがない・違う・失効したときは、どれも同じ 401 を返す", async () => {
    const active = await opened.insertApiKey();
    const revoked = await opened.insertApiKey(TEST_NOW);
    const rejected = [
      undefined,
      "",
      "Bearer",
      active,
      `Basic ${active}`,
      `Bearer ${active} extra`,
      `Bearer ${active}x`,
      `Bearer ${active.toUpperCase()}`,
      "Bearer other-token",
      `Bearer ${revoked}`,
    ];

    for (const authorization of rejected) {
      const res = await request(authorization);
      // 失敗したときに、どのヘッダーかが分かるように並べて比べる
      expect([authorization, res.status]).toEqual([authorization, 401]);
      expect(res.headers.get("WWW-Authenticate")).toBe("Bearer");
      expect(await res.json()).toEqual({
        error: {
          code: "unauthenticated",
          message: "A valid API key is required.",
          details: {},
        },
      });
    }
  });

  // ブラウザから呼べるようにすると、キーがサイトの JavaScript に入って誰でも見られる（ADR 0016 の論点 5）
  it.each([
    ["成功", "GET", "/v1/test/a/ping", true, 200],
    ["キーがない", "GET", "/v1/test/a/ping", false, 401],
    ["ルートがない", "GET", "/v1/test/a/missing", true, 404],
    ["書き込みのメソッド", "POST", "/v1/test/a/ping", true, 405],
    ["プリフライト", "OPTIONS", "/v1/test/a/ping", false, 401],
  ])(
    "ほかのオリジンからのリクエストに、CORS のヘッダーを付けない（%s）",
    async (_label, method, path, hasKey, status) => {
      const res = await opened.app.request(path, {
        method,
        headers: {
          Origin: "https://example.com",
          ...(method === "OPTIONS" && {
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
          }),
          ...(hasKey && {
            Authorization: `Bearer ${await opened.insertApiKey()}`,
          }),
        },
      });

      expect(res.status).toBe(status);
      expect(
        [...res.headers.keys()].filter((name) =>
          name.startsWith("access-control-"),
        ),
      ).toEqual([]);
    },
  );

  it("クエリに書いたキーは受け付けない（URL はログに残るため）", async () => {
    const key = await opened.insertApiKey();

    expect(
      (await request(undefined, `/v1/test/a/ping?api_key=${key}`)).status,
    ).toBe(401);
  });

  it("ルートがないパスは、キーがなければ 401、あれば 404 にする", async () => {
    expect((await request(undefined, "/v1/missing")).status).toBe(401);
    const res = await opened.get("/v1/test/a/missing");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: {
        code: "not_found",
        message: "The endpoint was not found.",
        details: {},
      },
    });
  });
});

describe("予想できない障害", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("DB の障害は internal_error の 500 にし、キーとそのハッシュをログに残さない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, insertApiKey, close } = await createTestPublicApp();
    const key = await insertApiKey();
    close();

    const res = await app.request("/v1/blogs", {
      headers: { Authorization: `Bearer ${key}` },
    });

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
    expect(logged).toContain('"path":"/v1/blogs"');
    expect(logged).toMatch(/Failed query: select .*api_keys/);
    expect(logged).not.toContain(key);
    expect(logged).not.toContain(await hashApiKey(key));
  });
});
