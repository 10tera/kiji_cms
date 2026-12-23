import type { Adapters } from "@kiji/core";
import { describe, expect, it } from "vitest";
import { createPublicApp } from "./app";

// このテストではアダプタを使わないので、呼ばれたら失敗するようにしておく
const unused = (name: string) => () => {
  throw new Error(`${name} はこのテストでは使わない`);
};

function createAdapters(): Adapters {
  return {
    auth: { authenticate: unused("auth.authenticate") },
    database: {
      get db(): never {
        return unused("database.db")();
      },
      batch: unused("database.batch"),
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

describe("createPublicApp", () => {
  it("GET は後ろのルートに進む", async () => {
    const app = createPublicApp(createAdapters());
    app.get("/ping", (c) => c.text("pong"));

    const res = await app.request("/v1/ping");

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

    const res = await app.request("/v1/ping", { method: "HEAD" });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  it("OPTIONS は 405 にせず後ろに進む（CORS のプリフライトのため）", async () => {
    const app = createPublicApp(createAdapters());
    app.options("/ping", (c) => c.body(null, 204));

    const res = await app.request("/v1/ping", { method: "OPTIONS" });

    expect(res.status).toBe(204);
  });

  it("/v1 の外のパスはアプリの対象外", async () => {
    const app = createPublicApp(createAdapters());

    const res = await app.request("/ping");

    expect(res.status).toBe(404);
  });
});
