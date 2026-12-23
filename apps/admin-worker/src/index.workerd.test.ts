import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// wrangler.jsonc の設定のまま workerd で動かし、エントリポイントの配線を確かめる（Node 上のテストは index.test.ts）。
// KIJI_DEV_AUTH は vitest.config.mts で "1" にしてある。フラグがないときの挙動は Node 上のテストで確かめている
// 認証を通ったかは 404 で見るので、エンドポイントを足しても作られないパスを使う
const UNROUTED_PATH = "/api/__workerd-test-unrouted";

describe("admin-worker (workerd)", () => {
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
