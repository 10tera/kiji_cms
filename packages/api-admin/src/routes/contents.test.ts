import { type NewCollection, publishContent } from "@kiji/core";
import { testClient } from "hono/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestAdminApp, TEST_NOW, type TestAdminApp } from "../testing";

const field = { label: "項目", required: false, description: "" } as const;
const blogs: NewCollection = {
  name: "blogs",
  label: "ブログ",
  kind: "list",
  fields: [
    { ...field, id: "title", type: "text", required: true, maxLength: 5 },
    { ...field, id: "count", type: "number", integer: false },
    { ...field, id: "pinned", type: "boolean" },
    { ...field, id: "cover", type: "image" },
  ],
};
const profile: NewCollection = {
  name: "profile",
  label: "プロフィール",
  kind: "object",
  fields: [{ ...field, id: "name", type: "text" }],
};
const MISSING_ID = "0194a000-0000-7000-8000-000000000001";
const blogsParam = { collection: "blogs" };

/** 一覧の応答のスラッグの並び */
const slugsOf = (body: object) =>
  "contents" in body && Array.isArray(body.contents)
    ? body.contents.map((content: { slug: string }) => content.slug)
    : [];

describe("/api/collections/:collection/contents", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
  });

  /** blogs（リスト形式）と profile（オブジェクト形式）があり、リクエストのたびに 1 秒進むアプリ */
  async function open() {
    let now = TEST_NOW;
    opened = await createTestAdminApp({
      clock: { now: () => (now = now.add({ seconds: 1 })) },
    });
    const client = testClient(opened.app).api.collections;
    const createdBlogs = await client.$post({ json: blogs });
    if (createdBlogs.status !== 201) throw new Error("blogs を作れない");
    const { id: blogsId } = await createdBlogs.json();
    const createdProfile = await client.$post({ json: profile });
    if (createdProfile.status !== 201) throw new Error("profile を作れない");
    const { id: profileId } = await createdProfile.json();
    const contents = client[":collection"].contents;
    return {
      ...opened,
      contents,
      blogsId,
      profileId,
      /** blogs のフィールド定義を置き換える（まだ更新していない blogs にだけ使う） */
      replaceFields: async (fields: NewCollection["fields"], version = 1) => {
        const res = await client[":collection"].$patch({
          param: blogsParam,
          json: { id: blogsId, version, fields },
        });
        if (res.status !== 200) throw new Error(`変えられない: ${res.status}`);
      },
      create: async (json: {
        slug?: string;
        data: Record<string, unknown>;
      }) => {
        const res = await contents.$post({
          param: blogsParam,
          json: { collectionId: blogsId, ...json },
        });
        if (res.status !== 201) throw new Error(`作れない: ${res.status}`);
        return res.json();
      },
    };
  }

  describe("POST", () => {
    it("下書きとして作り、201 で返す。同じものを ID で取れる", async () => {
      const { contents, adapters, blogsId } = await open();

      const res = await contents.$post({
        param: blogsParam,
        json: {
          collectionId: blogsId,
          slug: "first",
          data: { title: "最初", count: 1 },
        },
      });

      expect(res.status).toBe(201);
      const created = await res.json();
      const editor =
        await adapters.repositories.editors.findByAuthId("test-editor");
      expect(created).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
        slug: "first",
        locale: "ja",
        status: "draft",
        // 送らなかった項目は、任意の真偽値も null になる
        draft: { title: "最初", count: 1, pinned: null, cover: null },
        published: null,
        version: 1,
        createdAt: expect.stringMatching(/^2026-12-24T00:00:\d\d\.000Z$/),
        createdBy: editor?.id,
        updatedAt: expect.stringMatching(/^2026-12-24T00:00:\d\d\.000Z$/),
        updatedBy: editor?.id,
        publishedAt: null,
        revisedAt: null,
      });
      if (!("id" in created)) throw new Error("unreachable");
      const found = await contents[":id"].$get({
        param: { ...blogsParam, id: created.id },
      });
      expect(found.status).toBe(200);
      expect(await found.json()).toEqual(created);
    });

    it.each([
      { type: "boolean", required: true, default: true },
      { type: "text", required: true, default: "編集部" },
    ] as const)(
      "必須の $type の既定値は、作るときに省いたときだけ入れる",
      async (settings) => {
        const { contents, create, replaceFields } = await open();
        await replaceFields([{ ...field, ...settings, id: "flag" }]);

        const omitted = await create({ data: {} });
        expect(omitted).toMatchObject({ draft: { flag: settings.default } });
        const sentNull = await create({ data: { flag: null } });
        expect(sentNull).toMatchObject({ draft: { flag: null } });

        const saved = await contents[":id"].draft.$put({
          param: { ...blogsParam, id: omitted.id },
          json: { version: 1, data: {} },
        });
        expect(await saved.json()).toMatchObject({ draft: { flag: null } });
      },
    );

    it("スラッグを省くと、ランダムなスラッグを振る", async () => {
      const { create } = await open();
      const first = await create({ data: {} });
      const second = await create({ data: {} });

      expect(first.slug).toMatch(/^[a-z2-9]{12}$/);
      expect(second.slug).not.toBe(first.slug);
    });

    it("必須の値がなくても、文字数の上限を超えていても、下書きとして作れる", async () => {
      const { create } = await open();
      expect((await create({ data: {} })).draft).toMatchObject({ title: null });
      expect(
        (await create({ data: { title: "長すぎる題名" } })).draft,
      ).toMatchObject({ title: "長すぎる題名" });
    });

    it("同じスラッグがあれば 409 の slug_taken にする", async () => {
      const { contents, create, blogsId } = await open();
      await create({ slug: "first", data: {} });

      const res = await contents.$post({
        param: blogsParam,
        json: { collectionId: blogsId, slug: "first", data: {} },
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: { code: "slug_taken" } });
    });

    it("中身がフィールドの型に合わなければ 422 の validation_failed にし、フィールドごとの理由を返して、何も作らない", async () => {
      const { contents, blogsId } = await open();

      const res = await contents.$post({
        param: blogsParam,
        json: {
          collectionId: blogsId,
          data: { title: 1, cover: { mediaId: "x", alt: "" } },
        },
      });

      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: {
          code: "validation_failed",
          message: "The content does not match the collection's fields.",
          details: {
            issues: [
              { path: ["title"], message: expect.any(String) },
              { path: ["cover", "mediaId"], message: expect.any(String) },
            ],
          },
        },
      });
      const list = await contents.$get({ param: blogsParam, query: {} });
      expect(await list.json()).toMatchObject({ totalCount: 0 });
    });

    it("フィールド定義にない項目があれば、黙って捨てずに 422 の validation_failed にする", async () => {
      const { contents, blogsId } = await open();

      const res = await contents.$post({
        param: blogsParam,
        json: { collectionId: blogsId, data: { titel: "題名" } },
      });

      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({
        error: {
          code: "validation_failed",
          details: {
            issues: [
              {
                path: ["titel"],
                message: "The collection does not have this field.",
              },
            ],
          },
        },
      });
    });

    it("開いている間に名前が別のコレクションに付け替えられていたら、作らずに 404 にする", async () => {
      const { contents, profileId } = await open();

      const res = await contents.$post({
        param: blogsParam,
        json: { collectionId: profileId, data: {} },
      });

      expect(res.status).toBe(404);
      const list = await contents.$get({ param: blogsParam, query: {} });
      expect(await list.json()).toMatchObject({ totalCount: 0 });
    });

    it("メディア一覧にない画像があれば 422 の media_not_found にし、その ID を返す", async () => {
      const { contents, blogsId } = await open();

      const res = await contents.$post({
        param: blogsParam,
        json: {
          collectionId: blogsId,
          data: { cover: { mediaId: MISSING_ID, alt: "" } },
        },
      });

      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({
        error: {
          code: "media_not_found",
          details: { mediaIds: [MISSING_ID] },
        },
      });
    });

    it.each([
      { slug: "First", data: {} },
      { slug: "first" },
      { data: [] },
      { data: {}, status: "published" },
    ])(
      "リクエストの形が正しくなければ（%j）400 の invalid_request にする",
      async (body) => {
        const { app, blogsId } = await open();

        const res = await app.request("/api/collections/blogs/contents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ collectionId: blogsId, ...body }),
        });

        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: { code: "invalid_request" },
        });
      },
    );

    describe("オブジェクト形式", () => {
      const param = { collection: "profile" };

      it("スラッグなしで 1 件だけ作れ、2 件目は 409 の content_exists にする", async () => {
        const { contents, profileId } = await open();

        const first = await contents.$post({
          param,
          json: { collectionId: profileId, data: { name: "kiji" } },
        });
        expect(first.status).toBe(201);
        expect(await first.json()).toMatchObject({ slug: null });

        const second = await contents.$post({
          param,
          json: { collectionId: profileId, data: {} },
        });
        expect(second.status).toBe(409);
        expect(await second.json()).toMatchObject({
          error: { code: "content_exists" },
        });
      });

      it("スラッグを指定すると 400 の invalid_request にする", async () => {
        const { contents, profileId } = await open();

        const res = await contents.$post({
          param,
          json: { collectionId: profileId, slug: "me", data: {} },
        });

        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: {
            code: "invalid_request",
            details: { issues: [{ path: ["slug"] }] },
          },
        });
      });
    });
  });

  describe("中身の大きさ", () => {
    /** 上限（900,000 バイト）ちょうどの中身。日本語は 1 文字 3 バイトなので、文字数では測れない */
    const largest = { body: `${"あ".repeat(299_996)}a` };
    const tooLarge = { body: `${largest.body}a` };
    const bodyField = { ...field, id: "body", type: "textarea" } as const;

    it("上限ちょうどの中身は、下書きと公開中の両方に入れられる", async () => {
      const { contents, create, replaceFields } = await open();
      // 省いた項目は null で保存される。その分で上限を超えた扱いになると、公開できない
      await replaceFields([bodyField, { ...field, id: "lead", type: "text" }]);
      const { id } = await create({ data: largest });
      const param = { ...blogsParam, id };

      const published = await contents[":id"].publish.$post({
        param,
        json: { version: 1 },
      });
      expect(published.status).toBe(200);
      const saved = await contents[":id"].draft.$put({
        param,
        json: { version: 2, data: largest },
      });
      expect(saved.status).toBe(200);
    });

    it("上限を超えたら、作成・保存・公開のどれも 413 の content_too_large にして、何も変えない", async () => {
      const { contents, blogsId, create, replaceFields } = await open();
      await replaceFields([bodyField]);
      const created = await create({ data: {} });
      const param = { ...blogsParam, id: created.id };
      const json = { version: 1, data: tooLarge };

      const responses = [
        await contents.$post({
          param: blogsParam,
          json: { collectionId: blogsId, data: tooLarge },
        }),
        await contents[":id"].draft.$put({ param, json }),
        await contents[":id"].publish.$post({ param, json }),
      ];

      for (const res of responses) {
        expect(res.status).toBe(413);
        expect(await res.json()).toMatchObject({
          error: {
            code: "content_too_large",
            details: { maxBytes: 900_000 },
          },
        });
      }
      const found = await contents[":id"].$get({ param });
      expect(await found.json()).toEqual(created);
    });
  });

  describe("GET（一覧）", () => {
    it("更新が新しい順に、テキストエリアの値を除いて 1 件の取得と同じ形で返す", async () => {
      const { contents, create } = await open();
      const first = await create({ slug: "a", data: {} });
      const second = await create({ slug: "b", data: {} });

      const res = await contents.$get({ param: blogsParam, query: {} });

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        contents: [second, first],
        totalCount: 2,
        page: 1,
        limit: 20,
      });
    });

    it("テキストエリアの値は、下書きも公開中のものも、項目ごと省く", async () => {
      const { contents, create, replaceFields } = await open();
      await replaceFields([
        { ...field, id: "title", type: "text" },
        { ...field, id: "body", type: "textarea" },
      ]);
      const data = { title: "題名", body: "長い本文" };
      const { id } = await create({ data });
      const param = { ...blogsParam, id };
      await contents[":id"].publish.$post({ param, json: { version: 1 } });
      await contents[":id"].draft.$put({ param, json: { version: 2, data } });

      const res = await contents.$get({ param: blogsParam, query: {} });

      const body = await res.json();
      const listed = "contents" in body ? body.contents[0] : undefined;
      expect(listed?.draft).toEqual({ title: "題名" });
      expect(listed?.published).toEqual({ title: "題名" });
    });

    it("テキストエリアと消したフィールドの値は、DB からも読まない", async () => {
      const { adapters, contents, create, replaceFields } = await open();
      const title = { ...field, id: "title", type: "text" } as const;
      const body = { ...field, id: "body", type: "textarea" } as const;
      await replaceFields([title, body, { ...field, id: "old", type: "text" }]);
      await create({ data: { title: "題名", body: "本文", old: "古い値" } });
      await replaceFields([title, body], 2);
      const list = vi.spyOn(adapters.repositories.contents, "list");

      await contents.$get({ param: blogsParam, query: {} });

      const page = await list.mock.results[0]?.value;
      expect(page.contents[0].draft).toEqual({ title: "題名" });
    });

    it("ページ分け・並べ替え・状態の絞り込みができる", async () => {
      const { adapters, contents, create } = await open();
      for (const slug of ["a", "b", "c"]) await create({ slug, data: {} });

      const page = await contents.$get({
        param: blogsParam,
        query: { page: "2", limit: "2", orders: "createdAt" },
      });
      const body = await page.json();
      expect(slugsOf(body)).toEqual(["c"]);
      expect(body).toMatchObject({ totalCount: 3, page: 2, limit: 2 });

      const { repositories } = adapters;
      const collection = await repositories.collections.findByName("blogs");
      const {
        contents: [target],
      } = await repositories.contents.list({
        collectionId: collection?.id ?? "",
        locale: "ja",
        omitFieldIds: [],
        orderBy: "createdAt",
        direction: "asc",
        limit: 1,
        offset: 0,
      });
      if (!target) throw new Error("unreachable");
      await repositories.contents.update(
        target.id,
        "ja",
        publishContent(
          target,
          { title: "公開" },
          {
            at: TEST_NOW,
            by: target.createdBy,
          },
        ),
        1,
      );
      const published = await contents.$get({
        param: blogsParam,
        query: { status: "published" },
      });
      expect(await published.json()).toMatchObject({
        contents: [
          {
            slug: "a",
            status: "published",
            draft: null,
            published: { title: "公開" },
            publishedAt: "2026-12-24T00:00:00.000Z",
          },
        ],
        totalCount: 1,
      });
    });

    it("クエリが正しくなければ 400 の invalid_request にする", async () => {
      const { app } = await open();

      const res = await app.request(
        "/api/collections/blogs/contents?limit=101&orders=title",
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: {
          code: "invalid_request",
          details: { issues: [{ path: ["limit"] }, { path: ["orders"] }] },
        },
      });
    });
  });

  it("消したフィールドの値は返さず、あとから足したフィールドは null にする", async () => {
    const { contents, create, replaceFields } = await open();
    const { id } = await create({ data: { title: "題名", count: 1 } });
    await replaceFields([
      { ...field, id: "title", type: "text" },
      { ...field, id: "lead", type: "text" },
    ]);
    const draft = { title: "題名", lead: null };

    const res = await contents[":id"].$get({ param: { ...blogsParam, id } });
    expect(await res.json()).toMatchObject({ draft });
    const list = await contents.$get({ param: blogsParam, query: {} });
    const body = await list.json();
    expect("contents" in body && body.contents[0]?.draft).toEqual(draft);
  });

  /** 題名だけを入れたコンテンツを作り、保存・公開・非公開を呼べるようにする */
  async function openWithContent(data: Record<string, unknown> = {}) {
    const result = await open();
    const created = await result.create({
      slug: "first",
      data: { title: "最初", ...data },
    });
    const param = { ...blogsParam, id: created.id };
    const byId = result.contents[":id"];
    return {
      ...result,
      created,
      save: (json: { version: number; data: Record<string, unknown> }) =>
        byId.draft.$put({ param, json }),
      changeSlug: (json: { slug: string }) => byId.slug.$patch({ param, json }),
      publish: (json: { version: number; data?: Record<string, unknown> }) =>
        byId.publish.$post({ param, json }),
      unpublish: (json: { version: number }) =>
        byId.unpublish.$post({ param, json }),
      get: async () => (await byId.$get({ param })).json(),
    };
  }

  const empty = { count: null, pinned: null, cover: null };

  describe("PUT /:id/draft", () => {
    it("下書き全体を置き換え、版を進めて返す。省いた項目は、真偽値も含めて値なしになる", async () => {
      const { created, get, save } = await openWithContent({ count: 1 });

      const res = await save({ version: 1, data: { title: "直した" } });

      expect(res.status).toBe(200);
      const saved = await res.json();
      expect(saved).toEqual({
        ...created,
        draft: { ...empty, title: "直した" },
        version: 2,
        updatedAt: expect.any(String),
      });
      expect(saved).not.toMatchObject({ updatedAt: created.updatedAt });
      expect(await get()).toEqual(saved);
    });

    it("公開中のものを保存すると、公開中の中身は変わらず、下書きに入る", async () => {
      const { publish, save } = await openWithContent();
      await publish({ version: 1 });

      const res = await save({ version: 2, data: { title: "編集中" } });

      expect(await res.json()).toMatchObject({
        status: "published_with_draft",
        draft: { title: "編集中" },
        published: { title: "最初" },
        version: 3,
      });
    });

    it("必須の値がなくても保存できるが、型が違う値と定義にない項目は 422 にして、何も変えない", async () => {
      const { get, save } = await openWithContent();
      expect((await save({ version: 1, data: {} })).status).toBe(200);
      const before = await get();

      const res = await save({ version: 2, data: { title: 1, titel: "a" } });

      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({
        error: {
          code: "validation_failed",
          details: { issues: [{ path: ["title"] }, { path: ["titel"] }] },
        },
      });
      expect(await get()).toEqual(before);
    });

    it("メディア一覧にない画像があれば 422 の media_not_found にして、何も変えない", async () => {
      const { created, get, save } = await openWithContent();

      const res = await save({
        version: 1,
        data: { cover: { mediaId: MISSING_ID, alt: "" } },
      });

      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({
        error: { code: "media_not_found" },
      });
      expect(await get()).toEqual(created);
    });
  });

  describe("PATCH /:id/slug", () => {
    it("スラッグだけを変えて返す。中身・版・更新日時は変わらず、開いていた人はそのまま保存できる", async () => {
      const { changeSlug, get, publish, save } = await openWithContent();
      await publish({ version: 1 });
      await save({ version: 2, data: { title: "編集中" } });
      const before = await get();

      const res = await changeSlug({ slug: "second" });

      expect(res.status).toBe(200);
      const changed = await res.json();
      expect(changed).toEqual({ ...before, slug: "second" });
      expect(await get()).toEqual(changed);
      const saved = await save({ version: 3, data: { title: "続き" } });
      expect(await saved.json()).toMatchObject({ slug: "second", version: 4 });
    });

    it("ほかのコンテンツが使っていれば 409 の slug_taken にして変えない。今と同じスラッグなら成功する", async () => {
      const { changeSlug, create, get } = await openWithContent();
      await create({ slug: "second", data: {} });

      const res = await changeSlug({ slug: "second" });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: { code: "slug_taken" } });
      expect(await get()).toMatchObject({ slug: "first" });
      expect((await changeSlug({ slug: "first" })).status).toBe(200);
    });

    it("ほかのコレクションの ID を渡しても変えず、404 にする", async () => {
      const { contents, created, get } = await openWithContent();

      const res = await contents[":id"].slug.$patch({
        param: { collection: "profile", id: created.id },
        json: { slug: "second" },
      });

      expect(res.status).toBe(404);
      expect(await get()).toMatchObject({ slug: "first" });
    });

    it("オブジェクト形式では 400 の invalid_request にし、スラッグのないままにする", async () => {
      const { contents, profileId } = await open();
      const profileParam = { collection: "profile" };
      const created = await contents.$post({
        param: profileParam,
        json: { collectionId: profileId, data: {} },
      });
      const { id } = await created.json().then((body) => {
        if (!("id" in body)) throw new Error("作れない");
        return body;
      });
      const param = { ...profileParam, id };

      const res = await contents[":id"].slug.$patch({
        param,
        json: { slug: "about" },
      });

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: {
          code: "invalid_request",
          details: { issues: [{ path: ["slug"] }] },
        },
      });
      const found = await contents[":id"].$get({ param });
      expect(await found.json()).toMatchObject({ slug: null });
    });
  });

  describe("POST /:id/publish", () => {
    it("中身を省くと、今の下書きを公開し、下書きをなくす", async () => {
      const { publish } = await openWithContent();

      const res = await publish({ version: 1 });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({
        status: "published",
        draft: null,
        published: { title: "最初", pinned: null },
        version: 2,
      });
      if (!("publishedAt" in body)) throw new Error("unreachable");
      expect(body.publishedAt).toBe(body.updatedAt);
      expect(body.revisedAt).toBe(body.updatedAt);
    });

    it("中身を送ると、保存と公開を 1 回で行う。公開日時は変わらず、改訂日時が変わる", async () => {
      const { publish } = await openWithContent();
      const first = await (await publish({ version: 1 })).json();
      if (!("publishedAt" in first)) throw new Error("unreachable");

      const res = await publish({ version: 2, data: { title: "改訂" } });

      const body = await res.json();
      expect(body).toMatchObject({
        status: "published",
        draft: null,
        published: { ...empty, title: "改訂" },
        version: 3,
        publishedAt: first.publishedAt,
      });
      expect(body).not.toMatchObject({ revisedAt: first.revisedAt });
    });

    it.each([
      ["必須の値がない", {}],
      ["文字数の上限を超える", { title: "長すぎる題名" }],
      ["定義にない項目がある", { title: "題名", titel: "a" }],
    ])(
      "送った中身が条件に合わなければ（%s）422 にし、下書きも保存しない",
      async (_label, data) => {
        const { created, get, publish } = await openWithContent();

        const res = await publish({ version: 1, data });

        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({
          error: { code: "validation_failed" },
        });
        expect(await get()).toEqual(created);
      },
    );

    it("中身を省いたときも、今の下書きが条件に合わなければ 422 にする", async () => {
      const { publish, save } = await openWithContent();
      await save({ version: 1, data: {} });

      const res = await publish({ version: 2 });

      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({
        error: { details: { issues: [{ path: ["title"] }] } },
      });
    });

    it("消したフィールドの値が残った下書きも、その値を除いて公開できる", async () => {
      const { adapters, created, publish, replaceFields } =
        await openWithContent({ count: 1 });
      await replaceFields([{ ...field, id: "title", type: "text" }]);

      const res = await publish({ version: 1 });

      expect(res.status).toBe(200);
      const collection =
        await adapters.repositories.collections.findByName("blogs");
      const stored = await adapters.repositories.contents.findById(
        collection?.id ?? "",
        created.id,
        "ja",
      );
      expect(stored?.published).toEqual({ title: "最初" });
    });

    it("検証したあとでスキーマが変わっていたら、今のスキーマで検証し直す。合わなければ 422 にして公開せず、合えば公開する", async () => {
      const { adapters, created, get, publish, replaceFields } =
        await openWithContent();
      const { collections } = adapters.repositories;
      const stale = await collections.findByName("blogs");
      const title = { ...field, id: "title", type: "text" } as const;
      await replaceFields([{ ...title, maxLength: 1 }]);
      const find = vi.spyOn(collections, "findByName");
      find.mockResolvedValueOnce(stale);

      const rejected = await publish({ version: 1 });

      expect(rejected.status).toBe(422);
      expect(await rejected.json()).toMatchObject({
        error: { code: "validation_failed" },
      });
      expect(await get()).toMatchObject({ published: null, version: 1 });

      await replaceFields([title], 2);
      find.mockResolvedValueOnce(stale);
      const published = await publish({ version: 1 });
      expect(published.status).toBe(200);
      expect(await published.json()).toMatchObject({
        id: created.id,
        status: "published",
        version: 2,
      });
    });

    it("検証し直すたびにスキーマが変わり続けたら、409 の version_conflict にする", async () => {
      const { adapters, publish, replaceFields } = await openWithContent();
      const { collections } = adapters.repositories;
      const stale = await collections.findByName("blogs");
      await replaceFields([{ ...field, id: "title", type: "text" }]);
      const find = vi.spyOn(collections, "findByName").mockResolvedValue(stale);

      const res = await publish({ version: 1 });

      expect(res.status).toBe(409);
      expect(find).toHaveBeenCalledTimes(5);
    });

    it("中身を省いたのに下書きがなければ、409 の no_draft にする", async () => {
      const { get, publish } = await openWithContent();
      await publish({ version: 1 });
      const before = await get();

      const res = await publish({ version: 2 });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: { code: "no_draft" } });
      expect(await get()).toEqual(before);
    });
  });

  describe("POST /:id/unpublish", () => {
    it("公開中の中身を下書きに戻す", async () => {
      const { publish, unpublish } = await openWithContent();
      await publish({ version: 1 });

      const res = await unpublish({ version: 2 });

      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        status: "draft",
        draft: { title: "最初" },
        published: null,
        version: 3,
      });
    });

    it("編集中の下書きがあれば、下書きを残す", async () => {
      const { publish, save, unpublish } = await openWithContent();
      await publish({ version: 1 });
      await save({ version: 2, data: { title: "編集中" } });

      const res = await unpublish({ version: 3 });

      expect(await res.json()).toMatchObject({
        status: "draft",
        draft: { title: "編集中" },
        published: null,
      });
    });

    it("公開していなければ 409 の not_published にする", async () => {
      const { created, get, unpublish } = await openWithContent();

      const res = await unpublish({ version: 1 });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: { code: "not_published" },
      });
      expect(await get()).toEqual(created);
    });
  });

  it("保存・公開・非公開は、読んだときの版が古ければ 409 の version_conflict にし、何も変えない", async () => {
    const { get, publish, save, unpublish } = await openWithContent();
    await save({ version: 1, data: { title: "先の人" } });
    const before = await get();

    const responses = [
      await save({ version: 1, data: { title: "後の人" } }),
      await publish({ version: 1 }),
      await publish({ version: 1, data: { title: "後の人" } }),
      await unpublish({ version: 1 }),
    ];

    for (const res of responses) {
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: { code: "version_conflict" },
      });
    }
    expect(await get()).toEqual(before);
  });

  it.each([
    ["PUT", "draft", { version: 1 }],
    ["PUT", "draft", { data: {} }],
    ["PATCH", "slug", {}],
    ["PATCH", "slug", { slug: "" }],
    ["PATCH", "slug", { slug: "Hello" }],
    ["PATCH", "slug", { slug: "second", version: 1 }],
    ["POST", "publish", {}],
    ["POST", "publish", { version: 1, data: null }],
    ["POST", "unpublish", { version: "1" }],
    ["POST", "unpublish", { version: 1, data: {} }],
  ])(
    "%s /:id/%s は、本文の形が正しくなければ（%j）400 の invalid_request にする",
    async (method, action, body) => {
      const { app, created } = await openWithContent();

      const res = await app.request(
        `/api/collections/blogs/contents/${created.id}/${action}`,
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: { code: "invalid_request" },
      });
    },
  );

  describe("DELETE", () => {
    it("204 を返し、取れなくなる。もう一度消すと 404 になる", async () => {
      const { contents, create } = await open();
      const { id } = await create({ data: {} });
      const param = { ...blogsParam, id };

      expect((await contents[":id"].$delete({ param })).status).toBe(204);
      expect((await contents[":id"].$get({ param })).status).toBe(404);
      expect((await contents[":id"].$delete({ param })).status).toBe(404);
    });

    it("ほかのコレクションの ID を渡しても消さず、404 にする", async () => {
      const { contents, create } = await open();
      const { id } = await create({ data: {} });

      const res = await contents[":id"].$delete({
        param: { collection: "profile", id },
      });

      expect(res.status).toBe(404);
      const found = await contents[":id"].$get({
        param: { ...blogsParam, id },
      });
      expect(found.status).toBe(200);
    });
  });

  it("コレクションやコンテンツがなければ 404 の not_found にする", async () => {
    const { contents, blogsId } = await open();
    const missing = { collection: "missing" };
    const responses = [
      await contents.$get({ param: missing, query: {} }),
      await contents.$post({
        param: missing,
        json: { collectionId: blogsId, data: {} },
      }),
      await contents[":id"].$get({ param: { ...blogsParam, id: MISSING_ID } }),
      await contents[":id"].$delete({ param: { ...missing, id: MISSING_ID } }),
      await contents[":id"].draft.$put({
        param: { ...blogsParam, id: MISSING_ID },
        json: { version: 1, data: {} },
      }),
      await contents[":id"].slug.$patch({
        param: { ...blogsParam, id: MISSING_ID },
        json: { slug: "second" },
      }),
      await contents[":id"].publish.$post({
        param: { ...blogsParam, id: MISSING_ID },
        json: { version: 1 },
      }),
      await contents[":id"].unpublish.$post({
        param: { ...blogsParam, id: MISSING_ID },
        json: { version: 1 },
      }),
    ];
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
    }
  });
});
