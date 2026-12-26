import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestPublicApp, type TestPublicApp } from "../testing";

const KEY = "abcdefghijkmnpqrstuvwxyz23456789.webp";
const bytes = Uint8Array.of(1, 2, 3, 4);

describe("/v1/media/:key", () => {
  let opened: TestPublicApp;

  beforeEach(async () => {
    opened = await createTestPublicApp();
    await opened.storage.put(KEY, bytes.buffer, { contentType: "image/webp" });
  });

  afterEach(() => {
    opened.close();
  });

  it("API キーがなくても画像を返し、ずっとキャッシュさせる", async () => {
    const res = await opened.app.request(`/v1/media/${KEY}`);

    expect(res.status).toBe(200);
    expect(Object.fromEntries(res.headers)).toEqual({
      "content-type": "image/webp",
      "content-length": "4",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    });
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });

  it("HEAD は、本文なしで同じヘッダーを返す", async () => {
    const res = await opened.app.request(`/v1/media/${KEY}`, {
      method: "HEAD",
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Length")).toBe("4");
    expect(await res.text()).toBe("");
  });

  it("クエリが付いていても画像を返す", async () => {
    const res = await opened.app.request(`/v1/media/${KEY}?v=2`);

    expect(res.status).toBe(200);
  });

  it("ない画像は 404 の not_found にし、長くキャッシュさせるヘッダーを付けない", async () => {
    const res = await opened.app.request(
      `/v1/media/${KEY.replace("webp", "png")}`,
    );

    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBeNull();
    expect(await res.json()).toEqual({
      error: {
        code: "not_found",
        message: "The media was not found.",
        details: {},
      },
    });
  });

  it.each([
    ["フォルダのある名前", "backup/dump.webp"],
    ["短い名前", "a.webp"],
    ["画像でない拡張子", KEY.replace("webp", "html")],
    ["前後に余分な文字がある", `${KEY}\n`],
    ["R2 が受け付けない長さ", `${"a".repeat(2000)}.webp`],
  ])(
    "kiji が作るキーの形でなければ、ファイルがあっても 404 にする（%s）",
    async (_label, key) => {
      await opened.storage.put(key, bytes.buffer, {
        contentType: "text/html",
      });

      const res = await opened.app.request(
        `/v1/media/${encodeURIComponent(key)}`,
      );

      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
    },
  );

  it("書き込みのメソッドは 405 にし、画像を残す", async () => {
    const res = await opened.app.request(`/v1/media/${KEY}`, {
      method: "DELETE",
    });

    expect(res.status).toBe(405);
    expect(await opened.storage.get(KEY)).not.toBeNull();
  });

  it.each(["/v1/media", `/v1/media/${KEY}/extra`])(
    "画像のパスでない %s は、API キーがなければ 401 のまま",
    async (path) => {
      expect((await opened.app.request(path)).status).toBe(401);
    },
  );
});
