import { describe, expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import { saveContent, type SaveContentInput } from "./save-content";

const created = { id: "c1", version: 1 };
const input: SaveContentInput = {
  collection: { id: "col1", name: "blogs" },
  content: undefined,
  slug: undefined,
  data: { title: "題" },
  action: "draft",
};

/** 応答を順に返す API。送ったリクエストを「メソッド パス 本文」で記録する */
function serve(...responses: Response[]) {
  const sent: string[] = [];
  const client = createAdminApiClient(
    vi.fn<typeof fetch>(async (target, init) => {
      const url = target instanceof Request ? target.url : target;
      const request = new Request(new URL(url, "http://localhost"), init);
      const { pathname } = new URL(request.url);
      sent.push(`${request.method} ${pathname} ${await request.text()}`);
      const response = responses.shift();
      if (!response) {
        throw new Error("応答を用意していないリクエスト");
      }
      return response;
    }),
  );
  return { client, sent };
}

const failure = (status: number, code: string) =>
  Response.json({ error: { code, message: "x" } }, { status });

describe("saveContent", () => {
  it("新しいものは、下書きとして作る", async () => {
    const { client, sent } = serve(Response.json(created, { status: 201 }));
    expect(await saveContent(client, { ...input, slug: "hello" })).toEqual({
      saved: created,
    });
    expect(sent).toEqual([
      'POST /api/collections/blogs/contents {"collectionId":"col1","slug":"hello","data":{"title":"題"}}',
    ]);
  });

  it("新しいものを公開するときは、作ってから公開する", async () => {
    const published = { ...created, version: 2 };
    const { client, sent } = serve(
      Response.json(created, { status: 201 }),
      Response.json(published),
    );
    expect(await saveContent(client, { ...input, action: "publish" })).toEqual({
      saved: published,
    });
    expect(sent[1]).toBe(
      'POST /api/collections/blogs/contents/c1/publish {"version":1}',
    );
  });

  it("作ったあとの公開だけが失敗したら、作ったものと理由を返す", async () => {
    const { client } = serve(
      Response.json(created, { status: 201 }),
      failure(422, "validation_failed"),
    );
    expect(
      await saveContent(client, { ...input, action: "publish" }),
    ).toMatchObject({
      saved: created,
      publishError: { code: "validation_failed" },
    });
  });

  it("作るのに失敗したら、公開は試さずに例外にする", async () => {
    const { client, sent } = serve(failure(409, "slug_taken"));
    await expect(
      saveContent(client, { ...input, action: "publish" }),
    ).rejects.toMatchObject({ code: "slug_taken" });
    expect(sent).toHaveLength(1);
  });

  it.each([
    ["draft", "PUT", "draft"],
    ["publish", "POST", "publish"],
  ] as const)(
    "今あるものの %s は、版と中身を 1 回で送る",
    async (action, method, path) => {
      const { client, sent } = serve(Response.json({ id: "c1", version: 4 }));
      await saveContent(client, {
        ...input,
        content: { id: "c1", version: 3 },
        action,
      });
      expect(sent).toEqual([
        `${method} /api/collections/blogs/contents/c1/${path} {"version":3,"data":{"title":"題"}}`,
      ]);
    },
  );
});
