import { afterEach, describe, expect, it } from "vitest";
import { createTestPublicApp, TEST_NOW, type TestPublicApp } from "./testing";

describe("createTestPublicApp", () => {
  let opened: TestPublicApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
  });

  async function open(...args: Parameters<typeof createTestPublicApp>) {
    opened = await createTestPublicApp(...args);
    return opened;
  }

  it("GET は後ろのルートに進み、書き込みのメソッドは 405 になる", async () => {
    const { app, get } = await open();
    app.get("/test/a/ping", (c) => c.text("pong"));

    expect((await get("/v1/test/a/ping")).status).toBe(200);
    expect(
      (await app.request("/v1/test/a/ping", { method: "POST" })).status,
    ).toBe(405);
  });

  it("アプリに渡すストレージは読み取り専用で、テストが置いたものは読める", async () => {
    const { adapters, storage } = await open();
    const bytes = new TextEncoder().encode("img").buffer;

    await storage.put("m.webp", bytes, { contentType: "image/webp" });

    expect((await adapters.storage.get("m.webp"))?.contentType).toBe(
      "image/webp",
    );
    await expect(
      adapters.storage.put("x.webp", bytes, { contentType: "image/webp" }),
    ).rejects.toThrow("このストレージは読み取り専用です");
  });

  it("編集者は認証せず、時刻は TEST_NOW に止まる", async () => {
    const { adapters } = await open();

    expect(
      await adapters.auth.authenticate(new Request("https://example.com")),
    ).toBeNull();
    expect(adapters.clock.now().equals(TEST_NOW)).toBe(true);
  });
});
