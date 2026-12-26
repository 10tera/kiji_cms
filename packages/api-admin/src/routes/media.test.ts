import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestAdminApp, type TestAdminApp } from "../testing";

const MAX_SIZE = 10 * 1024 * 1024;
const PNG_HEAD = "\x89PNG\r\n\x1a\n";

const bytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

const png = bytes(`${PNG_HEAD}${"x".repeat(100)}`);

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
    expect(String(log.mock.calls[0]?.[0])).toContain(key);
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
    expect(String(log.mock.calls[0]?.[0])).toContain(put.mock.calls[0]?.[0]);
  });
});
