import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// wrangler.jsonc の設定のまま workerd で動かし、エントリポイントの配線を確かめる（Node 上のテストは index.test.ts）
describe("public-worker (workerd)", () => {
  it("GET でも未定義のパスは 404 を返す", async () => {
    const response = await exports.default.fetch(
      "https://api.example.com/v1/posts",
    );
    expect(response.status).toBe(404);
  });

  it("書き込みのメソッドは 405 を返す（公開 API は読み取り専用）", async () => {
    const response = await exports.default.fetch(
      "https://api.example.com/v1/posts",
      { method: "POST" },
    );
    expect(response.status).toBe(405);
  });

  it("Temporal をネイティブで使える（compatibility_date が 2026-12-01 以降。ADR 0005）", () => {
    expect(typeof Temporal.Now.instant).toBe("function");
  });
});
