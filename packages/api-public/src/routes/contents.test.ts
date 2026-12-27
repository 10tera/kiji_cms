import type { Editor, Field } from "@kiji/core";
import {
  createCollection,
  createContent,
  publishContent,
  saveContentDraft,
  unpublishContent,
  updateCollection,
} from "@kiji/core/admin";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestPublicApp, TEST_NOW, type TestPublicApp } from "../testing";

const editor: Editor = {
  id: "0194a000-0000-7000-8000-000000000001",
  authId: "auth-1",
  email: "editor@example.com",
  role: "admin",
  createdAt: TEST_NOW,
};

const publishedImageId = "0194a000-0000-7000-8000-0000000000a1";
const draftImageId = "0194a000-0000-7000-8000-0000000000a2";

const common = { required: false, description: "" } as const;
const titleField: Field = {
  ...common,
  id: "title",
  label: "タイトル",
  type: "text",
};
const coverField: Field = {
  ...common,
  id: "cover",
  label: "画像",
  type: "image",
};

const NOT_FOUND = {
  error: {
    code: "not_found",
    message: "The content was not found.",
    details: {},
  },
};

const notFound = (path: string) => ({ path, status: 404, body: NOT_FOUND });

/** 一覧の応答。記事はスラッグだけを比べる */
const pageOf = (slugs: string[], page: object) => ({
  contents: slugs.map((slug) => expect.objectContaining({ slug })),
  ...page,
});

function unwrap<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string } },
): T {
  if (!result.ok) throw new Error(`準備に失敗: ${result.error.code}`);
  return result.value;
}

describe("公開中のコンテンツの取得", () => {
  let opened: TestPublicApp;
  let now: Temporal.Instant;

  beforeEach(async () => {
    now = TEST_NOW;
    opened = await createTestPublicApp();
    await opened.adminRepositories.editors.insertIfAbsent(editor);
  });

  afterEach(() => {
    opened.close();
  });

  // 記事は、管理 API と同じサービスで用意する。1 回の操作ごとに 1 秒進める
  const admin = () => {
    now = now.add({ seconds: 1 });
    const at = now;
    return { repositories: opened.adminRepositories, clock: { now: () => at } };
  };

  async function addCollection(
    name: string,
    kind: "list" | "object",
    fields: Field[] = [titleField],
  ) {
    return unwrap(
      await createCollection(admin(), editor, {
        name,
        label: name,
        kind,
        fields,
      }),
    );
  }

  async function addDraft(
    collection: string,
    slug: string | undefined,
    data: Record<string, unknown>,
  ) {
    const found =
      await opened.adminRepositories.collections.findByName(collection);
    if (!found) throw new Error(`コレクションがない: ${collection}`);
    return unwrap(
      await createContent(admin(), editor, collection, {
        collectionId: found.id,
        slug,
        data,
      }),
    );
  }

  /** 作ってすぐに公開する */
  async function addPublished(...args: Parameters<typeof addDraft>) {
    const { id, version } = await addDraft(...args);
    return unwrap(
      await publishContent(admin(), editor, args[0], id, { version }),
    );
  }

  /** 公開した順に first・second・third を持つ blogs */
  async function addThree() {
    await addCollection("blogs", "list", [titleField, coverField]);
    for (const slug of ["first", "second", "third"]) {
      await addPublished("blogs", slug, { title: slug });
    }
  }

  async function fetchAll(...paths: string[]) {
    return Promise.all(
      paths.map(async (path) => {
        const res = await opened.get(path);
        return { path, status: res.status, body: await res.json() };
      }),
    );
  }

  it("リスト形式はスラッグで引き、フィールドを一番上の階層に並べて返す", async () => {
    await addCollection("blogs", "list");
    const { id } = await addPublished("blogs", "first", { title: "はじめに" });

    const res = await opened.get("/v1/blogs/first");

    expect(res.status).toBe(200);
    // 版・編集者・状態・下書きなど、管理のための項目を出さないことも、完全一致で確かめる
    expect(await res.json()).toEqual({
      id,
      slug: "first",
      createdAt: "2026-12-24T00:00:02.000Z",
      updatedAt: "2026-12-24T00:00:03.000Z",
      publishedAt: "2026-12-24T00:00:03.000Z",
      revisedAt: "2026-12-24T00:00:03.000Z",
      title: "はじめに",
    });
  });

  it("オブジェクト形式はコレクションの名前で 1 件を返し、slug は null にする", async () => {
    await addCollection("about", "object");
    await addPublished("about", undefined, { title: "このサイトについて" });

    const res = await opened.get("/v1/about");

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      slug: null,
      title: "このサイトについて",
    });
  });

  it("公開中に下書きを保存しても、公開中の中身だけを返す", async () => {
    await addCollection("blogs", "list", [titleField, coverField]);
    await opened.insertMedia({
      id: draftImageId,
      key: "draft.webp",
      createdBy: editor.id,
    });
    const { id, version } = await addPublished("blogs", "first", {
      title: "公開中",
    });
    unwrap(
      await saveContentDraft(admin(), editor, "blogs", id, {
        version,
        data: {
          title: "書きかけ",
          cover: { mediaId: draftImageId, alt: "秘密" },
        },
      }),
    );

    const res = await opened.get("/v1/blogs/first");

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ title: "公開中", cover: null });
  });

  it("画像は、リクエストを受けたホストの絶対 URL・alt・幅・高さで返す", async () => {
    await addCollection("blogs", "list", [coverField]);
    await opened.insertMedia({
      id: publishedImageId,
      key: "9f3k2.webp",
      createdBy: editor.id,
    });
    await addPublished("blogs", "first", {
      cover: { mediaId: publishedImageId, alt: "表紙" },
    });

    const res = await opened.get(
      "https://api.example.com/v1/blogs/first?locale=ja",
    );

    expect(await res.json()).toMatchObject({
      cover: {
        url: "https://api.example.com/v1/media/9f3k2.webp",
        alt: "表紙",
        width: 1200,
        height: 630,
      },
    });
  });

  it("公開したあとでフィールドを変えたら、今の定義に合わせて返す", async () => {
    const { id, version } = await addCollection("blogs", "list");
    await addPublished("blogs", "first", { title: "消えるタイトル" });
    const flag = { label: "旗", type: "boolean" } as const;
    unwrap(
      await updateCollection(admin(), editor, "blogs", {
        id,
        version,
        fields: [
          { ...common, id: "body", label: "本文", type: "textarea" },
          { ...common, ...flag, id: "optionalFlag" },
          {
            ...common,
            ...flag,
            id: "requiredFlag",
            required: true,
            default: true,
          },
          {
            ...common,
            id: "author",
            label: "著者",
            type: "text",
            required: true,
            default: "編集部",
          },
        ],
      }),
    );

    const body = await (await opened.get("/v1/blogs/first")).json();

    expect(body).not.toHaveProperty("title");
    // 値がなければ、任意は null、必須は既定値（ADR 0011 の論点 5）
    expect(body).toMatchObject({
      body: null,
      optionalFlag: null,
      requiredFlag: true,
      author: "編集部",
    });
  });

  it("公開していない記事は、ない記事と同じ 404 にする", async () => {
    await addCollection("blogs", "list");
    await addDraft("blogs", "draft", { title: "下書き" });
    const { id, version } = await addPublished("blogs", "closed", {
      title: "非公開に戻す",
    });
    unwrap(await unpublishContent(admin(), editor, "blogs", id, { version }));
    await addCollection("about", "object");
    await addDraft("about", undefined, { title: "下書き" });

    const paths = [
      "/v1/blogs/draft",
      "/v1/blogs/closed",
      "/v1/blogs/missing",
      "/v1/about",
    ];

    expect(await fetchAll(...paths)).toEqual(paths.map(notFound));
  });

  it("コレクションがないとき、形式と URL が合わないとき、ID で引いたときも 404 にする", async () => {
    await addCollection("blogs", "list");
    await addCollection("news", "list");
    const { id } = await addPublished("blogs", "first", { title: "a" });
    await addCollection("about", "object");
    await addPublished("about", undefined, { title: "b" });

    const paths = [
      "/v1/missing",
      "/v1/missing/first",
      "/v1/news/first",
      "/v1/about/first",
      `/v1/blogs/${id}`,
    ];

    expect(await fetchAll(...paths)).toEqual(paths.map(notFound));
  });

  it("オブジェクト形式では、一覧のクエリを付けても 1 件をそのまま返す", async () => {
    await addCollection("about", "object");
    await addPublished("about", undefined, { title: "a" });

    const [plain, withQuery] = await fetchAll(
      "/v1/about",
      "/v1/about?offset=5",
    );

    expect(plain?.status).toBe(200);
    expect(withQuery?.body).toEqual(plain?.body);
  });

  it.each(["blogs/first", "about", "blogs/missing"])(
    "対応していないクエリは、無視せずに 400 にする（/v1/%s）",
    async (path) => {
      await addCollection("blogs", "list");
      await addPublished("blogs", "first", { title: "a" });
      await addCollection("about", "object");
      await addPublished("about", undefined, { title: "b" });

      const [found] = await fetchAll(`/v1/${path}?fields=title`);

      expect(found).toMatchObject({
        status: 400,
        body: {
          error: {
            code: "invalid_request",
            details: { issues: [{ path: ["fields"] }] },
          },
        },
      });
    },
  );

  it("locale に既定のロケールを指定したら、指定しないときと同じ応答にする", async () => {
    await addCollection("blogs", "list");
    await addPublished("blogs", "first", { title: "a" });

    const [plain, withLocale] = await fetchAll(
      "/v1/blogs/first",
      "/v1/blogs/first?locale=ja",
    );

    expect(withLocale?.status).toBe(200);
    expect(withLocale?.body).toEqual(plain?.body);
  });

  it("既定のロケールのほかを指定したら、黙って既定のロケールで返さずに 400 にする", async () => {
    await addCollection("blogs", "list");
    await addPublished("blogs", "first", { title: "a" });
    await addCollection("about", "object");
    await addPublished("about", undefined, { title: "b" });
    const paths = [
      "/v1/blogs/first?locale=en",
      "/v1/blogs/first?locale=",
      "/v1/blogs/first?locale=ja&locale=en",
      "/v1/blogs/missing?locale=en",
      "/v1/about?locale=en",
    ];

    expect(await fetchAll(...paths)).toEqual(
      paths.map((path) => ({
        path,
        status: 400,
        body: {
          error: {
            code: "invalid_request",
            message: "The query parameters are invalid.",
            details: {
              issues: [
                {
                  path: ["locale"],
                  message: "Only the default locale is supported.",
                },
              ],
            },
          },
        },
      })),
    );
  });

  describe("リスト形式の一覧", () => {
    it("公開日時が新しい順に、1 件の取得と同じ形で返す", async () => {
      await addThree();

      const [list, third] = await fetchAll("/v1/blogs", "/v1/blogs/third");

      expect(list).toMatchObject({
        status: 200,
        body: { contents: [third?.body, {}, {}] },
      });
      expect(list?.body).toEqual(
        pageOf(["third", "second", "first"], {
          totalCount: 3,
          offset: 0,
          limit: 10,
        }),
      );
    });

    it("offset・limit・orders で、範囲と並びを変えられる", async () => {
      await addThree();

      const [middle, beyond] = await fetchAll(
        "/v1/blogs?offset=1&limit=1&orders=publishedAt",
        "/v1/blogs?offset=3",
      );

      expect(middle?.body).toEqual(
        pageOf(["second"], { totalCount: 3, offset: 1, limit: 1 }),
      );
      expect(beyond?.body).toEqual(
        pageOf([], { totalCount: 3, offset: 3, limit: 10 }),
      );
    });

    it("公開していないものは、一覧にも総件数にも入れない。公開中のものは下書きがあっても公開中の中身を返す", async () => {
      await addCollection("blogs", "list");
      await addDraft("blogs", "draft", { title: "下書き" });
      const { id, version } = await addPublished("blogs", "first", {
        title: "公開中",
      });
      unwrap(
        await saveContentDraft(admin(), editor, "blogs", id, {
          version,
          data: { title: "書きかけ" },
        }),
      );

      const res = await opened.get("/v1/blogs");

      expect(await res.json()).toMatchObject({
        contents: [{ slug: "first", title: "公開中" }],
        totalCount: 1,
      });
    });

    it("公開中の記事がなければ、404 ではなく空の一覧にする", async () => {
      await addCollection("blogs", "list");

      const [list] = await fetchAll("/v1/blogs");

      expect(list).toMatchObject({
        status: 200,
        body: { contents: [], totalCount: 0 },
      });
    });

    it("画像と、値のない項目の扱いも 1 件の取得と同じにする", async () => {
      await addCollection("blogs", "list", [
        coverField,
        {
          id: "flag",
          label: "旗",
          required: true,
          description: "",
          type: "boolean",
          default: true,
        },
      ]);
      await opened.insertMedia({
        id: publishedImageId,
        key: "9f3k2.webp",
        createdBy: editor.id,
      });
      const cover = { mediaId: publishedImageId, alt: "表紙" };
      await addPublished("blogs", "first", { cover, flag: false });
      await addPublished("blogs", "second", { cover, flag: true });

      const res = await opened.get("https://api.example.com/v1/blogs");

      const image = {
        url: "https://api.example.com/v1/media/9f3k2.webp",
        alt: "表紙",
        width: 1200,
        height: 630,
      };
      expect(await res.json()).toMatchObject({
        contents: [
          { cover: image, flag: true },
          { cover: image, flag: false },
        ],
      });
    });

    it.each([
      ["offset", "offset=-1"],
      ["offset", "offset=1.5"],
      ["offset", "offset=1000001"],
      ["limit", "limit=0"],
      ["limit", "limit=101"],
      ["limit", "limit="],
      ["limit", "limit=1&limit=2"],
      ["orders", "orders=title"],
      ["orders", "orders=-publishedAt,createdAt"],
      ["locale", "locale=en"],
      ["fields", "fields=title"],
      ["filters", "filters=title[equals]a&limit=5"],
    ])("%s が正しくなければ（%s）400 にする", async (name, query) => {
      await addCollection("blogs", "list");

      const res = await opened.get(`/v1/blogs?${query}`);

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: {
          code: "invalid_request",
          message: "The query parameters are invalid.",
          details: {
            issues: [{ path: [name], message: expect.any(String) }],
          },
        },
      });
    });
  });
});
