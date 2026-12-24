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
  ACCESS_TEAM_DOMAIN: "required",
  ACCESS_AUD: "required",
  // .dev.vars にだけ置くので、wrangler.jsonc にはない（テストでは vitest.config.mts で入れている）
  KIJI_DEV_AUTH: "optional",
} as const satisfies EnvKeyKinds;

// wrangler.jsonc の設定のまま workerd で動かし、エントリポイントの配線を確かめる（Node 上のテストは index.test.ts）。
// KIJI_DEV_AUTH は vitest.config.mts で "1" にしてある。フラグがないときの挙動は Node 上のテストで確かめている
// 認証を通ったかは 404 で見るので、エンドポイントを足しても作られないパスを使う
const UNROUTED_PATH = "/api/__workerd-test-unrouted";

describe("admin-worker (workerd)", () => {
  // workerd の env には、wrangler.jsonc のほかに .dev.vars と vitest.config.mts の bindings の値も入る。
  // 必須のキーを手元の .dev.vars にだけ書くと、ここは通っても .dev.vars のない環境で落ちる
  it("手書きの Env の必須のキーが、実際の env にそろっている", () => {
    const required = Object.entries(ENV_KEYS)
      .filter(([, kind]) => kind === "required")
      .map(([key]) => key);
    expect(Object.keys(env)).toEqual(expect.arrayContaining(required));
  });

  it("ローカル開発（KIJI_DEV_AUTH=1 かつ localhost）なら認証を通る", async () => {
    const response = await exports.default.fetch(
      `http://localhost:8787${UNROUTED_PATH}`,
    );
    // 認証は通り、ルートがないので 404 になる
    expect(response.status).toBe(404);
  });

  it("KIJI_DEV_AUTH=1 でも、本番のホスト名で Access の JWT がなければ 401 を返す", async () => {
    const response = await exports.default.fetch(
      `https://admin.example.com${UNROUTED_PATH}`,
    );
    expect(response.status).toBe(401);
  });
});
