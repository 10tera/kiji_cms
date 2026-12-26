import type { NewCollection } from "@kiji/core";
import { testClient } from "hono/testing";
import { afterEach, describe, expect, it } from "vitest";
import { createTestAdminApp, TEST_NOW, type TestAdminApp } from "../testing";

const blogs: NewCollection = {
  name: "blogs",
  label: "ブログ",
  kind: "list",
  fields: [
    {
      id: "title",
      type: "text",
      label: "タイトル",
      required: true,
      description: "",
    },
  ],
};

/** 型の上では送れない本文を送る */
function postRaw(app: TestAdminApp["app"], body: string) {
  return app.request("/api/collections", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("/api/collections", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
  });

  async function open(...args: Parameters<typeof createTestAdminApp>) {
    opened = await createTestAdminApp(...args);
    return { ...opened, client: testClient(opened.app) };
  }

  describe("POST /api/collections", () => {
    it("作ったコレクションを 201 で返し、同じものを名前で取れる", async () => {
      const { client } = await open();

      const res = await client.api.collections.$post({ json: blogs });

      expect(res.status).toBe(201);
      const created = await res.json();
      expect(created).toEqual({
        ...blogs,
        id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
        version: 1,
        // 日時は保存する形（ミリ秒 3 桁）にそろえる（ADR 0014）
        createdAt: "2026-12-24T00:00:00.000Z",
        updatedAt: "2026-12-24T00:00:00.000Z",
      });
      const found = await client.api.collections[":collection"].$get({
        param: { collection: "blogs" },
      });
      expect(found.status).toBe(200);
      expect(await found.json()).toEqual(created);
    });

    it("同じ名前のコレクションがあれば 409 の name_taken にし、元のものを変えない", async () => {
      const { adapters, client } = await open();
      await client.api.collections.$post({ json: blogs });

      const res = await client.api.collections.$post({
        json: { ...blogs, label: "別のブログ" },
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: { code: "name_taken" } });
      expect(await adapters.repositories.collections.list()).toMatchObject([
        { name: "blogs", label: "ブログ" },
      ]);
    });

    it("入力が正しくなければ 400 の invalid_request にし、合わない項目の場所と理由を返して、何も作らない", async () => {
      const { adapters, app } = await open();

      const res = await postRaw(
        app,
        JSON.stringify({
          ...blogs,
          name: "media",
          fields: [{ ...blogs.fields[0], id: "createdAt" }],
        }),
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: {
          code: "invalid_request",
          message: "The request body is invalid.",
          details: {
            issues: [
              { path: ["name"], message: "This collection name is reserved." },
              {
                path: ["fields", 0, "id"],
                message: "This field ID is reserved.",
              },
            ],
          },
        },
      });
      expect(await adapters.repositories.collections.list()).toEqual([]);
    });

    it.each(["{", ""])(
      "JSON として読めない本文（%j）も、同じエラーの形の 400 にする",
      async (body) => {
        const { app } = await open();

        const res = await postRaw(app, body);

        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({
          error: {
            code: "invalid_request",
            message: "The request body is not valid JSON.",
            details: {},
          },
        });
      },
    );

    it("Content-Type が JSON でなければ 400 にする（別のサイトのフォームから送れないように）", async () => {
      const { adapters, app } = await open();

      const res = await app.request("/api/collections", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(blogs),
      });

      expect(res.status).toBe(400);
      expect(await adapters.repositories.collections.list()).toEqual([]);
    });
  });

  describe("GET /api/collections", () => {
    it("1 つもなければ空の一覧を返す", async () => {
      const { client } = await open();

      const res = await client.api.collections.$get();

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ collections: [] });
    });

    it("作った順に返す。フィールド定義は含めない", async () => {
      let now = TEST_NOW;
      const { client } = await open({ clock: { now: () => now } });
      await client.api.collections.$post({ json: blogs });
      now = now.add({ seconds: 1 });
      await client.api.collections.$post({
        json: { ...blogs, name: "about", label: "概要", kind: "object" },
      });

      const res = await client.api.collections.$get();

      expect(await res.json()).toEqual({
        collections: [
          {
            id: expect.any(String),
            name: "blogs",
            label: "ブログ",
            kind: "list",
            version: 1,
            createdAt: "2026-12-24T00:00:00.000Z",
            updatedAt: "2026-12-24T00:00:00.000Z",
          },
          {
            id: expect.any(String),
            name: "about",
            label: "概要",
            kind: "object",
            version: 1,
            createdAt: "2026-12-24T00:00:01.000Z",
            updatedAt: "2026-12-24T00:00:01.000Z",
          },
        ],
      });
    });
  });

  describe("GET /api/collections/:collection", () => {
    it("なければ 404 の not_found にする", async () => {
      const { client } = await open();

      const res = await client.api.collections[":collection"].$get({
        param: { collection: "missing" },
      });

      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({
        error: {
          code: "not_found",
          message: "The collection was not found.",
          details: {},
        },
      });
    });
  });
});
