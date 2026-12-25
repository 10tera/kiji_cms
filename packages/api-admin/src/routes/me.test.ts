import { actions } from "@kiji/core";
import { testClient } from "hono/testing";
import { afterEach, describe, expect, it } from "vitest";
import {
  createTestAdminApp,
  TEST_IDENTITY,
  TEST_NOW,
  type TestAdminApp,
} from "../testing";

describe("GET /api/me", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
  });

  async function open(...args: Parameters<typeof createTestAdminApp>) {
    opened = await createTestAdminApp(...args);
    // 管理画面の hc と同じく、AdminApp の型からルートを引くクライアント。ルートの型が AdminApp に載っていなければ型エラーになる
    return { ...opened, client: testClient(opened.app) };
  }

  it("ログイン中の編集者と、管理者ができるすべての操作を返す（認証基盤の ID は返さない）", async () => {
    const { adapters, client } = await open();

    const res = await client.api.me.$get();

    expect(res.status).toBe(200);
    const me = await res.json();
    const editor = await adapters.repositories.editors.findByAuthId(
      TEST_IDENTITY.authId,
    );
    expect(me).toEqual({
      id: editor?.id,
      email: TEST_IDENTITY.email,
      role: "admin",
      actions: [...actions],
    });
    expect(me).not.toHaveProperty("authId");
  });

  it("まだ何も許していない役割（viewer）なら、できる操作は空", async () => {
    const { adapters, client } = await open();
    // 登録のサービスは MVP では管理者にしか登録しないので、役割の違う編集者は先に直接入れておく
    await adapters.repositories.editors.insertIfAbsent({
      id: "0194a000-0000-7000-8000-000000000009",
      authId: TEST_IDENTITY.authId,
      email: TEST_IDENTITY.email,
      role: "viewer",
      createdAt: TEST_NOW,
    });

    const res = await client.api.me.$get();

    expect(await res.json()).toMatchObject({ role: "viewer", actions: [] });
  });

  it("認証できなければ 401 を返す", async () => {
    const { client } = await open({ auth: { authenticate: async () => null } });

    const res = await client.api.me.$get();

    expect(res.status).toBe(401);
  });
});
