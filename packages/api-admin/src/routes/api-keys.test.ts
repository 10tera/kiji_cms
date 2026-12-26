import { hashApiKey } from "@kiji/core";
import { testClient } from "hono/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestAdminApp, TEST_NOW, type TestAdminApp } from "../testing";

describe("/api/api-keys", () => {
  let opened: TestAdminApp;
  let now: Temporal.Instant;

  beforeEach(async () => {
    now = TEST_NOW;
    opened = await createTestAdminApp({ clock: { now: () => now } });
  });

  afterEach(() => {
    opened.close();
  });

  const routes = () => testClient(opened.app).api["api-keys"];

  async function issue(name: string) {
    const res = await routes().$post({ json: { name } });
    if (!res.ok) throw new Error(`発行に失敗: ${res.status}`);
    return { res, issued: await res.json() };
  }

  async function list() {
    const res = await routes().$get();
    if (!res.ok) throw new Error(`一覧の取得に失敗: ${res.status}`);
    return res.json();
  }

  it("発行した応答でだけ値を返し、DB にはハッシュを渡す", async () => {
    const insert = vi.spyOn(opened.adapters.repositories.apiKeys, "insert");

    const { res, issued } = await issue(" 本番サイト用 ");

    expect(res.status).toBe(201);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const { key, ...rest } = issued;
    expect(key).toMatch(/^kiji_[a-z0-9]{40}$/);
    expect(rest).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
      name: "本番サイト用",
      keyPrefix: key.slice(0, 13),
      createdAt: "2026-12-24T00:00:00.000Z",
      revokedAt: null,
    });
    expect(insert.mock.calls[0]?.[1]).toBe(await hashApiKey(key));
    expect(JSON.stringify(insert.mock.calls)).not.toContain(key);
    expect(await list()).toEqual({ apiKeys: [rest] });
  });

  it("同じ名前でも発行でき、新しい順に並ぶ", async () => {
    const { issued: first } = await issue("本番");
    now = now.add({ seconds: 1 });
    const { issued: second } = await issue("本番");

    expect((await list()).apiKeys.map(({ id }) => id)).toEqual([
      second.id,
      first.id,
    ]);
  });

  it.each([
    ["名前がない", {}],
    ["名前が空白だけ", { name: " " }],
    ["名前が 101 文字", { name: "a".repeat(101) }],
    ["知らない項目がある", { name: "a", key: "kiji_mine" }],
  ])("%sなら 400 にし、発行しない", async (_label, body) => {
    const res = await opened.app.request("/api/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
    expect(await list()).toEqual({ apiKeys: [] });
  });

  it("失効しても一覧に残り、もう一度失効させても最初の日時のまま 204 にする", async () => {
    const { id } = (await issue("本番")).issued;
    const { issued: other } = await issue("開発");

    for (const _ of [1, 2]) {
      now = now.add({ hours: 1 });
      const res = await routes()[":id"].$delete({ param: { id } });
      expect(res.status).toBe(204);
    }

    const { apiKeys } = await list();
    expect(new Map(apiKeys.map((key) => [key.id, key.revokedAt]))).toEqual(
      new Map([
        [id, "2026-12-24T01:00:00.000Z"],
        [other.id, null],
      ]),
    );
  });

  it("ないキーを失効させようとしたら 404 にする", async () => {
    const res = await routes()[":id"].$delete({ param: { id: "missing" } });

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });
});
