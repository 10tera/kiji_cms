import type { NewCollection } from "@kiji/core";
import { testClient } from "hono/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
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

const MISSING_ID = "0194a000-0000-7000-8000-0000000000ff";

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

  /** blogs を作り、1 秒進めてから更新できるようにしたアプリ */
  async function openWithBlogs() {
    let now = TEST_NOW;
    const result = await open({ clock: { now: () => now } });
    const res = await result.client.api.collections.$post({ json: blogs });
    if (res.status !== 201) throw new Error(`作れない: ${res.status}`);
    now = now.add({ seconds: 1 });
    return { ...result, created: await res.json() };
  }

  /** 画面を開いている間に、ほかの人が blogs の名前を変え、別のコレクションに blogs と付けたアプリ。版は同じ 1 になる */
  async function openWithSwappedName() {
    const result = await openWithBlogs();
    const { client, created } = result;
    await client.api.collections[":collection"].$patch({
      param: { collection: "blogs" },
      json: { id: created.id, version: 1, name: "old-blogs" },
    });
    await client.api.collections.$post({
      json: { ...blogs, label: "別のブログ" },
    });
    return result;
  }

  describe("POST /api/collections", () => {
    it("作ったコレクションを 201 で返し、同じものを名前で取れる", async () => {
      const { client } = await open();

      const res = await client.api.collections.$post({ json: blogs });

      expect(res.status).toBe(201);
      const created = await res.json();
      expect(created).toEqual({
        ...blogs,
        retiredFieldIds: [],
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

    it.each([
      ["任意の真偽値に既定値を付ける", { required: false, default: false }],
      ["必須の真偽値の既定値を省く", { required: true }],
      [
        "任意のテキストに既定値を付ける",
        { type: "text", required: false, default: "a" },
      ],
      [
        "選択肢にない既定値を付ける",
        {
          type: "select",
          options: ["お知らせ"],
          required: true,
          default: "イベント",
        },
      ],
    ])(
      "%sと 400 の invalid_request にする（ADR 0027・0033）",
      async (_label, flag) => {
        const { app } = await open();
        const field = { id: "flag", label: "旗", type: "boolean", ...flag };

        const res = await postRaw(
          app,
          JSON.stringify({ ...blogs, fields: [field] }),
        );

        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: {
            code: "invalid_request",
            details: { issues: [{ path: ["fields", 0, "default"] }] },
          },
        });
      },
    );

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

  describe("PATCH /api/collections/:collection", () => {
    const blogsParam = { param: { collection: "blogs" } };

    it("送った項目だけを変え、版を 1 つ進めて、更新した日時を入れる", async () => {
      const { client, created } = await openWithBlogs();

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 1, label: "日記" },
      });

      expect(res.status).toBe(200);
      const updated = await res.json();
      expect(updated).toEqual({
        ...created,
        label: "日記",
        version: 2,
        updatedAt: "2026-12-24T00:00:01.000Z",
      });
      const found =
        await client.api.collections[":collection"].$get(blogsParam);
      expect(await found.json()).toEqual(updated);
    });

    it("名前とフィールド定義を変えられ、古い名前では引けなくなる", async () => {
      const { client, created } = await openWithBlogs();
      const fields: NewCollection["fields"] = [
        {
          id: "day",
          type: "date",
          label: "日付",
          required: false,
          description: "",
        },
        ...blogs.fields,
      ];

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 1, name: "posts", fields },
      });

      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        name: "posts",
        label: "ブログ",
        fields,
      });
      const old = await client.api.collections[":collection"].$get(blogsParam);
      expect(old.status).toBe(404);
    });

    it("読んだ版が古ければ 409 の version_conflict にし、何も変えない", async () => {
      const { adapters, client, created } = await openWithBlogs();
      const patch = (label: string) =>
        client.api.collections[":collection"].$patch({
          ...blogsParam,
          json: { id: created.id, version: 1, label },
        });
      await patch("1 人目");

      const res = await patch("2 人目");

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: { code: "version_conflict" },
      });
      expect(
        await adapters.repositories.collections.findByName("blogs"),
      ).toMatchObject({ label: "1 人目", version: 2 });
    });

    it("サービスが読んだあとで先に更新されても、409 の version_conflict にする", async () => {
      const { adapters, client, created } = await openWithBlogs();
      const { collections } = adapters.repositories;
      const stale = await collections.findByName("blogs");
      await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 1, label: "1 人目" },
      });
      vi.spyOn(collections, "findByName").mockResolvedValueOnce(stale);

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 1, label: "2 人目" },
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: { code: "version_conflict" },
      });
      expect(await collections.findByName("blogs")).toMatchObject({
        label: "1 人目",
      });
    });

    it("ほかのコレクションの名前には変えられず、409 の name_taken にする", async () => {
      const { client, created } = await openWithBlogs();
      await client.api.collections.$post({ json: { ...blogs, name: "news" } });

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 1, name: "news" },
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: { code: "name_taken" } });
    });

    it("フィールドの種類は変えられず、入力の誤りと同じ形の 400 で場所を返す", async () => {
      const { adapters, client, created } = await openWithBlogs();

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: {
          id: created.id,
          version: 1,
          fields: [
            { id: "title", type: "number", label: "タイトル", required: true },
          ],
        },
      });

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: {
          code: "invalid_request",
          message: "The request body is invalid.",
          details: {
            issues: [
              {
                path: ["fields", 0, "type"],
                message: "The type of an existing field cannot be changed.",
              },
            ],
          },
        },
      });
      expect(
        await adapters.repositories.collections.findByName("blogs"),
      ).toMatchObject({ fields: blogs.fields, version: 1 });
    });

    it("消したフィールドの ID を記録し、足し直そうとしたら 400 で場所を返して、何も変えない", async () => {
      const { client, created } = await openWithBlogs();
      const day: NewCollection["fields"][number] = {
        id: "day",
        type: "date",
        label: "日付",
        required: false,
        description: "",
      };
      const patch = (version: number, fields: NewCollection["fields"]) =>
        client.api.collections[":collection"].$patch({
          ...blogsParam,
          json: { id: created.id, version, fields },
        });
      const removed = await patch(1, [day]);
      expect(await removed.json()).toMatchObject({
        fields: [day],
        retiredFieldIds: ["title"],
      });

      // 種類が同じでも足し直せない
      const res = await patch(2, [day, ...blogs.fields]);

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: {
          code: "invalid_request",
          message: "The request body is invalid.",
          details: {
            issues: [
              {
                path: ["fields", 1, "id"],
                message: "The ID of a deleted field cannot be reused.",
              },
            ],
          },
        },
      });
      const found =
        await client.api.collections[":collection"].$get(blogsParam);
      expect(await found.json()).toMatchObject({
        fields: [day],
        retiredFieldIds: ["title"],
        version: 2,
      });

      // 別のフィールドを消すと、前の記録に足す
      const next = await patch(2, []);
      expect(await next.json()).toMatchObject({
        retiredFieldIds: ["title", "day"],
      });
    });

    it("フィールドを変えない更新では、消したフィールドの ID の記録を失わない", async () => {
      const { client, created } = await openWithBlogs();
      await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 1, fields: [] },
      });

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: created.id, version: 2, label: "日記" },
      });

      expect(await res.json()).toMatchObject({
        label: "日記",
        retiredFieldIds: ["title"],
      });
    });

    it("公開中の記事が新しい条件を満たさなければ、422 の schema_change_rejected で記事と理由を返し、何も変えない。直して公開すれば変えられる", async () => {
      const { client, created } = await openWithBlogs();
      const api = client.api.collections[":collection"];
      const posted = await api.contents.$post({
        ...blogsParam,
        json: {
          collectionId: created.id,
          slug: "hello",
          data: { title: "はじめまして" },
        },
      });
      const content = await posted.json();
      if (!("id" in content)) throw new Error("作れない");
      const param = { ...blogsParam.param, id: content.id };
      await api.contents[":id"].publish.$post({ param, json: { version: 1 } });
      const patch = () =>
        api.$patch({
          ...blogsParam,
          json: {
            id: created.id,
            version: 1,
            fields: blogs.fields.map((title) => ({ ...title, maxLength: 3 })),
          },
        });

      const res = await patch();

      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: {
          code: "schema_change_rejected",
          message: "Some published contents do not satisfy the new schema.",
          details: {
            contents: [
              {
                id: content.id,
                slug: "hello",
                locale: "ja",
                status: "published",
                title: "はじめまして",
                problems: [{ fieldId: "title", reason: "max_length" }],
              },
            ],
            contentCount: 1,
          },
        },
      });
      expect(await (await api.$get(blogsParam)).json()).toEqual(created);

      await api.contents[":id"].publish.$post({
        param,
        json: { version: 2, data: { title: "挨拶" } },
      });
      expect((await patch()).status).toBe(200);
    });

    it("必須のフィールドを足すとき、値のない公開中の記事があれば既定値を求め、下書きだけなら求めない", async () => {
      const { client, created } = await openWithBlogs();
      const api = client.api.collections[":collection"];
      const posted = await api.contents.$post({
        ...blogsParam,
        json: { collectionId: created.id, data: { title: "題名" } },
      });
      const content = await posted.json();
      if (!("id" in content)) throw new Error("作れない");
      const add = async (id: string, version: number, value?: string) => {
        const current = await (await api.$get(blogsParam)).json();
        if (!("fields" in current)) throw new Error("取れない");
        const res = await api.$patch({
          ...blogsParam,
          json: {
            id: created.id,
            version,
            fields: [
              ...current.fields,
              {
                id,
                label: "足した欄",
                type: "text",
                required: true,
                ...(value !== undefined && { default: value }),
              },
            ],
          },
        });
        return res.status;
      };
      expect(await add("lead", 1)).toBe(200);
      await api.contents[":id"].publish.$post({
        param: { ...blogsParam.param, id: content.id },
        json: { version: 1, data: { title: "題名", lead: "前書き" } },
      });

      expect(await add("author", 2)).toBe(422);
      expect(await add("author", 2, "編集部")).toBe(200);
    });

    it("形式を変えようとしたら 400 にする", async () => {
      const { app, created } = await openWithBlogs();

      const res = await app.request("/api/collections/blogs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: created.id, version: 1, kind: "object" }),
      });

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: { code: "invalid_request" },
      });
    });

    it("なければ 404 の not_found にする", async () => {
      const { client } = await open();

      const res = await client.api.collections[":collection"].$patch({
        ...blogsParam,
        json: { id: MISSING_ID, version: 1, label: "日記" },
      });

      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
    });
  });

  describe("DELETE /api/collections/:collection", () => {
    it("消して、本文のない 204 を返す。ほかのコレクションは残る", async () => {
      const { adapters, client, created } = await openWithBlogs();
      await client.api.collections.$post({ json: { ...blogs, name: "news" } });

      const res = await client.api.collections[":collection"].$delete({
        param: { collection: "blogs" },
        query: { id: created.id },
      });

      expect(res.status).toBe(204);
      expect(await res.text()).toBe("");
      expect(await adapters.repositories.collections.list()).toMatchObject([
        { name: "news" },
      ]);
    });

    it("なければ 404 の not_found にする", async () => {
      const { client } = await open();

      const res = await client.api.collections[":collection"].$delete({
        param: { collection: "missing" },
        query: { id: MISSING_ID },
      });

      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
    });

    it("見ていたコレクションの ID を送らなければ 400 の invalid_request にし、何も消さない", async () => {
      const { adapters, app } = await openWithBlogs();

      const res = await app.request("/api/collections/blogs", {
        method: "DELETE",
      });

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: {
          code: "invalid_request",
          details: { issues: [{ path: ["id"] }] },
        },
      });
      expect(await adapters.repositories.collections.list()).toHaveLength(1);
    });
  });

  describe("名前が別のコレクションに付け替えられたとき", () => {
    it("更新は 404 の not_found にし、別のコレクションを上書きしない", async () => {
      const { adapters, client, created } = await openWithSwappedName();

      const res = await client.api.collections[":collection"].$patch({
        param: { collection: "blogs" },
        json: { id: created.id, version: 1, label: "日記" },
      });

      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
      expect(
        await adapters.repositories.collections.findByName("blogs"),
      ).toMatchObject({ label: "別のブログ", version: 1 });
    });

    it("削除は 404 の not_found にし、どちらのコレクションも消さない", async () => {
      const { adapters, client, created } = await openWithSwappedName();

      const res = await client.api.collections[":collection"].$delete({
        param: { collection: "blogs" },
        query: { id: created.id },
      });

      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
      expect(await adapters.repositories.collections.list()).toMatchObject([
        { name: "old-blogs" },
        { name: "blogs" },
      ]);
    });
  });
});
