import { testClient } from "hono/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestAdminApp, TEST_NOW, type TestAdminApp } from "../testing";

const MEGABYTE = 1024 * 1024;
// 既定の上限
const MAX_SIZE = 10 * MEGABYTE;
const PNG_HEAD = "\x89PNG\r\n\x1a\n";

const bytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

const png = bytes(`${PNG_HEAD}${"x".repeat(100)}`);

const mediaId = (n: number) => `0194a000-0000-7000-8000-00000000000${n}`;

describe("POST /api/media", () => {
  let opened: TestAdminApp;

  beforeEach(async () => {
    opened = await createTestAdminApp();
  });

  afterEach(() => {
    opened.close();
  });

  /** 実際のサーバーと同じく、本文の長さを Content-Length に入れて送る。ヘッダーは null で外せる */
  function upload({
    query = {},
    body = png,
    headers = {},
  }: {
    query?: Record<string, string>;
    body?: Uint8Array<ArrayBuffer> | ReadableStream;
    headers?: Record<string, string | null>;
  } = {}) {
    const params = new URLSearchParams({
      filename: "写真.png",
      width: "1200",
      height: "630",
      ...query,
    });
    const all = {
      "Content-Type": "image/png",
      "Content-Length":
        body instanceof Uint8Array ? String(body.byteLength) : null,
      ...headers,
    };
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      body,
      duplex: "half",
      headers: Object.entries(all).flatMap(([name, value]) =>
        value === null ? [] : [[name, value] satisfies [string, string]],
      ),
    };
    return opened.app.request(`/api/media?${params}`, init);
  }

  const registered = () =>
    opened.adapters.repositories.media.list({ limit: 10, offset: 0 });

  it("ファイルを保存し、メタデータを登録して 201 で返す", async () => {
    const res = await upload();

    expect(res.status).toBe(201);
    const json = await res.json();
    const editor =
      await opened.adapters.repositories.editors.findByAuthId("test-editor");
    expect(json).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
      key: expect.stringMatching(/^[a-z0-9]{32}\.png$/),
      filename: "写真.png",
      contentType: "image/png",
      size: png.byteLength,
      width: 1200,
      height: 630,
      createdAt: "2026-12-24T00:00:00.000Z",
      createdBy: editor?.id,
    });
    const { media, totalCount } = await registered();
    expect(totalCount).toBe(1);
    const stored = await opened.adapters.storage.get(media[0]?.key ?? "");
    expect(stored?.contentType).toBe("image/png");
    expect(
      new Uint8Array(await new Response(stored?.body).arrayBuffer()),
    ).toEqual(png);
  });

  it("本文が細切れに届いても、種類を見分けて全体を保存する", async () => {
    const chunks = Array.from(png, (byte) => Uint8Array.of(byte));
    const body = new ReadableStream({
      pull(controller) {
        const chunk = chunks.shift();
        if (chunk) controller.enqueue(chunk);
        else controller.close();
      },
    });

    const res = await upload({
      body,
      headers: { "Content-Length": String(png.byteLength) },
    });

    expect(res.status).toBe(201);
    const { media } = await registered();
    const stored = await opened.adapters.storage.get(media[0]?.key ?? "");
    expect(stored?.size).toBe(png.byteLength);
  });

  it("Content-Type のパラメータと大文字小文字は見ない", async () => {
    const res = await upload({
      headers: { "Content-Type": "Image/PNG; name=a" },
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ contentType: "image/png" });
  });

  it("上限ちょうどの大きさは受け付ける", async () => {
    const body = new Uint8Array(MAX_SIZE);
    body.set(png);

    expect((await upload({ body })).status).toBe(201);
  });

  it("上限を設定で変えると、次のアップロードから新しい上限で確かめる", async () => {
    const { settings } = opened.adapters.repositories;
    const body = new Uint8Array(MAX_SIZE + 1);
    body.set(png);

    await settings.setMaxMediaSize(MAX_SIZE + MEGABYTE, TEST_NOW);
    expect((await upload({ body })).status).toBe(201);

    await settings.setMaxMediaSize(MEGABYTE, TEST_NOW);
    const res = await upload({ body: new Uint8Array(MEGABYTE + 1) });
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({
      error: { code: "file_too_large", details: { maxSize: MEGABYTE } },
    });
    // 上限を下げても、前からある画像は残る
    expect((await registered()).totalCount).toBe(1);
  });

  it.each<
    [string, Parameters<typeof upload>[0], number, string, object | undefined]
  >([
    [
      "ファイル名が空白だけ",
      { query: { filename: " " } },
      400,
      "invalid_request",
      undefined,
    ],
    [
      "ファイル名が 256 文字",
      { query: { filename: "a".repeat(256) } },
      400,
      "invalid_request",
      undefined,
    ],
    ["幅が 0", { query: { width: "0" } }, 400, "invalid_request", undefined],
    [
      "高さが整数でない",
      { query: { height: "1.5" } },
      400,
      "invalid_request",
      undefined,
    ],
    [
      "高さが 65536",
      { query: { height: "65536" } },
      400,
      "invalid_request",
      undefined,
    ],
    ["本文が空", { body: new Uint8Array(0) }, 400, "invalid_request", {}],
    [
      "Content-Length が数字でない",
      { headers: { "Content-Length": "1e2" } },
      400,
      "invalid_request",
      {},
    ],
    [
      "Content-Length がない",
      { headers: { "Content-Length": null } },
      411,
      "length_required",
      {},
    ],
    [
      "上限を 1 バイト超える",
      { headers: { "Content-Length": String(MAX_SIZE + 1) } },
      413,
      "file_too_large",
      { maxSize: MAX_SIZE },
    ],
    [
      "SVG",
      {
        body: bytes("<svg/>"),
        headers: { "Content-Type": "image/svg+xml" },
      },
      415,
      "unsupported_media_type",
      {},
    ],
    [
      "PNG と名乗る SVG",
      { body: bytes("<svg/>") },
      415,
      "unsupported_media_type",
      {},
    ],
    [
      "JPEG と名乗る PNG",
      { headers: { "Content-Type": "image/jpeg" } },
      415,
      "unsupported_media_type",
      {},
    ],
    [
      "Content-Type がない",
      { headers: { "Content-Type": null } },
      415,
      "unsupported_media_type",
      {},
    ],
  ])(
    "%sなら断り、何も保存しない",
    async (_label, input, status, code, details) => {
      const put = vi.spyOn(opened.adapters.storage, "put");

      const res = await upload(input);

      expect(res.status).toBe(status);
      expect(await res.json()).toMatchObject({
        error: { code, ...(details && { details }) },
      });
      expect(put).not.toHaveBeenCalled();
      expect((await registered()).totalCount).toBe(0);
    },
  );

  it("ファイルの保存に失敗したら、登録しない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(opened.adapters.storage, "put").mockRejectedValue(
      new Error("R2 の障害"),
    );

    expect((await upload()).status).toBe(500);
    expect((await registered()).totalCount).toBe(0);
  });

  it("登録に失敗したら、保存したファイルを消す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const put = vi.spyOn(opened.adapters.storage, "put");
    vi.spyOn(opened.adapters.repositories.media, "insert").mockRejectedValue(
      new Error("D1 の障害"),
    );

    expect((await upload()).status).toBe(500);
    const key = put.mock.calls[0]?.[0] ?? "";
    expect(key).not.toBe("");
    expect(await opened.adapters.storage.get(key)).toBeNull();
  });

  it("登録の応答だけが失われ、実際には登録されていれば、ファイルを消さずに成功にする", async () => {
    const { media } = opened.adapters.repositories;
    const insert = media.insert.bind(media);
    vi.spyOn(media, "insert").mockImplementation(async (item) => {
      await insert(item);
      throw new Error("D1 の応答が届かない");
    });

    expect((await upload()).status).toBe(201);
    const key = (await registered()).media[0]?.key ?? "";
    expect(await opened.adapters.storage.get(key)).not.toBeNull();
  });

  it("登録されたかを確かめられなければ、ファイルを残し、キーをログに残す", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const put = vi.spyOn(opened.adapters.storage, "put");
    const { media } = opened.adapters.repositories;
    vi.spyOn(media, "insert").mockRejectedValue(new Error("D1 の障害"));
    vi.spyOn(media, "findById").mockRejectedValue(new Error("D1 の障害"));

    expect((await upload()).status).toBe(500);
    const key = put.mock.calls[0]?.[0] ?? "";
    expect(await opened.adapters.storage.get(key)).not.toBeNull();
    expect(JSON.stringify(log.mock.calls[0])).toContain(key);
  });

  it("登録に失敗し、ファイルも消せなければ、残ったファイルのキーをログに残す", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const put = vi.spyOn(opened.adapters.storage, "put");
    vi.spyOn(opened.adapters.storage, "delete").mockRejectedValue(
      new Error("R2 の障害"),
    );
    vi.spyOn(opened.adapters.repositories.media, "insert").mockRejectedValue(
      new Error("D1 の障害"),
    );

    expect((await upload()).status).toBe(500);
    expect(JSON.stringify(log.mock.calls[0])).toContain(put.mock.calls[0]?.[0]);
  });
});

describe("/api/media", () => {
  let opened: TestAdminApp;

  beforeEach(async () => {
    opened = await createTestAdminApp();
    // 編集者を登録しておく（メディアの created_by が参照する）
    await opened.app.request("/api/me");
  });

  afterEach(() => {
    opened.close();
  });

  const routes = () => testClient(opened.app).api.media;

  /** `n` 番目のメディア。大きいほど新しい */
  async function addMedia(n: number) {
    const { repositories, storage } = opened.adapters;
    const editor = await repositories.editors.findByAuthId("test-editor");
    const media = {
      id: mediaId(n),
      key: `k${n}.png`,
      filename: `写真${n}.png`,
      contentType: "image/png",
      size: png.byteLength,
      width: 1200,
      height: 630,
      createdBy: editor?.id ?? "",
    };
    const createdAt = TEST_NOW.add({ seconds: n });
    await repositories.media.insert({ ...media, createdAt });
    await storage.put(media.key, png.buffer, { contentType: "image/png" });
    return { ...media, createdAt: `2026-12-24T00:00:0${n}.000Z` };
  }

  /** メディアを使う記事を、API を通して作る */
  async function useMedia(id: string) {
    const { collections } = testClient(opened.app).api;
    const created = await collections.$post({
      json: {
        name: "blogs",
        label: "ブログ",
        kind: "list",
        fields: [
          { id: "cover", label: "画像", type: "image", required: false },
        ],
      },
    });
    if (!created.ok)
      throw new Error(`コレクションの作成に失敗: ${created.status}`);
    const { id: collectionId } = await created.json();
    const content = await collections[":collection"].contents.$post({
      param: { collection: "blogs" },
      json: {
        collectionId,
        slug: "hello",
        data: { cover: { mediaId: id, alt: "" } },
      },
    });
    if (!content.ok) throw new Error(`記事の作成に失敗: ${content.status}`);
    const usage = {
      contentId: (await content.json()).id,
      slug: "hello",
      collection: { name: "blogs", label: "ブログ" },
    };
    return { usages: [usage], usageCount: 1 };
  }

  const fileExists = async (key: string) =>
    (await opened.adapters.storage.get(key)) !== null;

  it("一覧は新しい順で、ページ分けと総件数が付く", async () => {
    const first = await addMedia(1);
    const second = await addMedia(2);
    const third = await addMedia(3);

    const all = await routes().$get({ query: {} });
    expect(all.status).toBe(200);
    expect(await all.json()).toEqual({
      media: [third, second, first],
      totalCount: 3,
      page: 1,
      limit: 20,
    });
    const next = await routes().$get({ query: { page: "2", limit: "2" } });
    expect(await next.json()).toEqual({
      media: [first],
      totalCount: 3,
      page: 2,
      limit: 2,
    });
  });

  it("一覧の limit が 100 を超えたら 400 にする", async () => {
    const res = await routes().$get({ query: { limit: "101" } });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
  });

  it("1 件の取得は、使用箇所と総件数も返す", async () => {
    const used = await addMedia(1);
    const unused = await addMedia(2);
    const usage = await useMedia(used.id);

    const res = await routes()[":id"].$get({ param: { id: used.id } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ...used, ...usage });
    const other = await routes()[":id"].$get({ param: { id: unused.id } });
    expect(await other.json()).toEqual({
      ...unused,
      usages: [],
      usageCount: 0,
    });
  });

  it("使われていなければ、登録もファイルも消して 204 にする", async () => {
    const { id, key } = await addMedia(1);
    const other = await addMedia(2);

    const res = await routes()[":id"].$delete({ param: { id } });

    expect(res.status).toBe(204);
    expect((await routes()[":id"].$get({ param: { id } })).status).toBe(404);
    expect(await fileExists(key)).toBe(false);
    expect(await fileExists(other.key)).toBe(true);
  });

  it("使われていれば 409 で使用箇所を返し、登録もファイルも残す", async () => {
    const { id, key } = await addMedia(1);
    const usage = await useMedia(id);

    const res = await routes()[":id"].$delete({ param: { id } });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: {
        code: "media_in_use",
        message: "The media is in use.",
        details: usage,
      },
    });
    expect((await routes()[":id"].$get({ param: { id } })).status).toBe(200);
    expect(await fileExists(key)).toBe(true);
  });

  it("画像のフィールドを消すと、記事に値が残っていても画像を消せる", async () => {
    const { id } = await addMedia(1);
    await useMedia(id);
    const { collections } = testClient(opened.app).api;
    const param = { collection: "blogs" };
    const before = await collections[":collection"].$get({ param });
    if (!before.ok) throw new Error(`取得に失敗: ${before.status}`);
    const { id: collectionId, version } = await before.json();

    const updated = await collections[":collection"].$patch({
      param,
      json: { id: collectionId, version, fields: [] },
    });

    expect(await updated.json()).toMatchObject({ retiredFieldIds: ["cover"] });
    const media = await routes()[":id"].$get({ param: { id } });
    expect(await media.json()).toMatchObject({ usages: [], usageCount: 0 });
    expect((await routes()[":id"].$delete({ param: { id } })).status).toBe(204);
  });

  it("画像のファイルを、ブラウザに残させずに返す", async () => {
    const { id } = await addMedia(1);

    const res = await routes()[":id"].file.$get({ param: { id } });

    expect(res.status).toBe(200);
    expect(Object.fromEntries(res.headers)).toEqual({
      "content-type": "image/png",
      "content-length": String(png.byteLength),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png);
  });

  it("登録があってもファイルがなければ、ファイルの取得は 404 にする", async () => {
    const { id, key } = await addMedia(1);
    await opened.adapters.storage.delete(key);

    const res = await routes()[":id"].file.$get({ param: { id } });

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("ないメディアの取得と削除は 404 にする", async () => {
    const param = { id: "missing" };

    for (const res of [
      await routes()[":id"].$get({ param }),
      await routes()[":id"].file.$get({ param }),
      await routes()[":id"].$delete({ param }),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
    }
  });

  it("DB から消せなければ、ファイルを消さずに 500 にする", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { id, key } = await addMedia(1);
    vi.spyOn(opened.adapters.repositories.media, "delete").mockRejectedValue(
      new Error("D1 の障害"),
    );

    const res = await routes()[":id"].$delete({ param: { id } });

    expect(res.status).toBe(500);
    expect(await fileExists(key)).toBe(true);
    expect((await routes()[":id"].$get({ param: { id } })).status).toBe(200);
    expect(JSON.stringify(log.mock.calls[0])).toContain("消さないこと");
  });

  it("ファイルを消せなければ 500 にし、残ったファイルのキーをログに残す", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { id, key } = await addMedia(1);
    vi.spyOn(opened.adapters.storage, "delete").mockRejectedValue(
      new Error("R2 の障害"),
    );

    const res = await routes()[":id"].$delete({ param: { id } });

    expect(res.status).toBe(500);
    expect(JSON.stringify(log.mock.calls[0])).toContain(
      `ファイルを消せなかった: ${key}`,
    );
    expect((await routes()[":id"].$get({ param: { id } })).status).toBe(404);
  });
});
