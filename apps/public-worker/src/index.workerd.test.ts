import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Env } from "./adapters";

/** Env のキーごとに、省略できる（`?` が付く）なら "optional"、そうでなければ "required" */
type EnvKeyKinds = {
  [K in keyof Env]-?: undefined extends Env[K] ? "optional" : "required";
};

// 手書きの Env（adapters.ts）のキーの一覧。Env にキーを足したり、必須かどうかを変えたりしてここを直し忘れると、
// 型エラーになる（wrangler types で生成しない理由は TODO.md Phase 1「マイグレーション」）
const ENV_KEYS = {
  DB: "required",
  MEDIA: "required",
} as const satisfies EnvKeyKinds;

// wrangler.jsonc の設定のまま workerd で動かし、エントリポイントの配線を確かめる（Node 上のテストは index.test.ts）
describe("public-worker (workerd)", () => {
  // workerd の env には、wrangler.jsonc のほかに .dev.vars の値も入る。
  // 必須のキーを手元の .dev.vars にだけ書くと、ここは通っても .dev.vars のない環境で落ちる
  it("手書きの Env の必須のキーが、実際の env にそろっている", () => {
    const required = Object.entries(ENV_KEYS)
      .filter(([, kind]) => kind === "required")
      .map(([key]) => key);
    expect(Object.keys(env)).toEqual(expect.arrayContaining(required));
  });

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
