import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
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
  // 認証を通ると管理 API が D1 の editors を引き、初めてなら登録する（ADR 0025）。
  // 当て済みのマイグレーションは d1_migrations に記録されて飛ばされる
  beforeAll(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  });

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
    // ローカル開発用の Auth が返す人も、本番と同じく D1 の editors に登録される（ADR 0025）
    const registered = await env.DB.prepare(
      "SELECT email, role FROM editors WHERE auth_id = 'local-dev'",
    ).first();
    expect(registered).toEqual({ email: "dev@localhost", role: "admin" });
  });

  it("KIJI_DEV_AUTH=1 でも、本番のホスト名で Access の JWT がなければ 401 を返す", async () => {
    const response = await exports.default.fetch(
      `https://admin.example.com${UNROUTED_PATH}`,
    );
    expect(response.status).toBe(401);
  });

  // 先頭のバイトを確かめるために分けたストリームでも、長さが分かったまま R2 に渡る（長さが分からないと R2 が拒否する）
  // ことは、本物の workerd でしか確かめられない。1 回で届く小さい本文と、何回かに分かれて届く大きい本文の両方で見る
  it.each([100, 3_000_000])(
    "%i バイトの画像をアップロードすると、R2 と D1 に残り、管理 API から読める",
    async (size) => {
      const image = new Uint8Array(size).fill(1);
      image.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

      const response = await exports.default.fetch(
        "http://localhost:8787/api/media?filename=a.png&width=1&height=1",
        {
          method: "POST",
          headers: {
            "Content-Type": "image/png",
            "Content-Length": String(size),
          },
          body: image,
        },
      );

      expect(response.status).toBe(201);
      const { id } = await response.json<{ id: string }>();
      const row = await env.DB.prepare(
        "SELECT key, size FROM media WHERE id = ?",
      )
        .bind(id)
        .first<{ key: string; size: number }>();
      expect(row?.size).toBe(size);
      const stored = await env.MEDIA.get(row?.key ?? "");
      expect(stored?.httpMetadata?.contentType).toBe("image/png");
      expect(new Uint8Array((await stored?.arrayBuffer()) ?? [])).toEqual(
        image,
      );
      const file = await exports.default.fetch(
        `http://localhost:8787/api/media/${id}/file`,
      );
      expect(file.headers.get("Content-Length")).toBe(String(size));
      expect(new Uint8Array(await file.arrayBuffer())).toEqual(image);
    },
  );
});
