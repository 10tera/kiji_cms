import type { PublicAdapters } from "@kiji/core/public";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
    repositories: { apiKeys: { isActive: async () => true } },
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

const headers = { Authorization: "Bearer kiji_test" };

describe("createPublicApp", () => {
  it("GET は後ろのルートに進む", async () => {
    const app = createPublicApp(createAdapters());
    app.get("/ping", (c) => c.text("pong"));

    const res = await app.request("/v1/ping", { headers });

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
    app.get("/ping", (c) => c.text("pong"));

    const res = await app.request("/v1/ping", { method: "HEAD", headers });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  it("OPTIONS は 405 にせず後ろに進む（CORS のプリフライトのため）", async () => {
    const app = createPublicApp(createAdapters());
    app.options("/ping", (c) => c.body(null, 204));

    const res = await app.request("/v1/ping", { method: "OPTIONS", headers });

    expect(res.status).toBe(204);
  });

  it("/v1 の外のパスはアプリの対象外", async () => {
    const app = createPublicApp(createAdapters());

    const res = await app.request("/ping");

    expect(res.status).toBe(404);
  });
});

describe("API キーの認証", () => {
  let opened: TestPublicApp;

  beforeEach(async () => {
    opened = await createTestPublicApp();
    opened.app.get("/ping", (c) => c.text("pong"));
  });

  afterEach(() => {
    opened.close();
  });

  const request = (authorization?: string, path = "/v1/ping") =>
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

  it("クエリに書いたキーは受け付けない（URL はログに残るため）", async () => {
    const key = await opened.insertApiKey();

    expect((await request(undefined, `/v1/ping?api_key=${key}`)).status).toBe(
      401,
    );
  });

  it("ルートがないパスは、キーがなければ 401、あれば 404 にする", async () => {
    expect((await request(undefined, "/v1/missing")).status).toBe(401);
    expect((await opened.get("/v1/missing")).status).toBe(404);
  });
});
