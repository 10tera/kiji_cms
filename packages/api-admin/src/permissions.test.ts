import { afterEach, describe, expect, it } from "vitest";
import {
  createTestAdminApp,
  TEST_IDENTITY,
  TEST_NOW,
  type TestAdminApp,
} from "./testing";

// サービスでの `can()` の呼び忘れを見つけるテスト（ADR 0020）。ルートを足したら、下のどちらかの表に足す。
// 足し忘れは「すべてのルートが表にある」のテストで失敗する

/** 権限を確かめるルート。本文が要るものは、検証を通る本文を書く（検証は権限の判定より前に行われるため） */
const guardedRoutes: {
  route: string;
  path?: string;
  body?: object;
  headers?: Record<string, string>;
}[] = [
  { route: "GET /api/api-keys" },
  { route: "POST /api/api-keys", body: { name: "本番サイト用" } },
  { route: "DELETE /api/api-keys/:id", path: "/api/api-keys/missing" },
  { route: "GET /api/collections" },
  {
    route: "POST /api/collections",
    body: { name: "blogs", label: "ブログ", kind: "list", fields: [] },
  },
  // 対象がなくても、404 ではなく 403 にする（あるかどうかを、権限のない人に教えない）
  {
    route: "GET /api/collections/:collection",
    path: "/api/collections/missing",
  },
  {
    route: "PATCH /api/collections/:collection",
    path: "/api/collections/missing",
    body: { id: "0194a000-0000-7000-8000-0000000000c1", version: 1 },
  },
  {
    route: "DELETE /api/collections/:collection",
    path: "/api/collections/missing?id=0194a000-0000-7000-8000-0000000000c1",
  },
  {
    route: "GET /api/collections/:collection/contents",
    path: "/api/collections/missing/contents",
  },
  {
    route: "POST /api/collections/:collection/contents",
    path: "/api/collections/missing/contents",
    body: { collectionId: "0194a000-0000-7000-8000-0000000000c1", data: {} },
  },
  {
    route: "GET /api/collections/:collection/contents/:id",
    path: "/api/collections/missing/contents/missing",
  },
  {
    route: "PUT /api/collections/:collection/contents/:id/draft",
    path: "/api/collections/missing/contents/missing/draft",
    body: { version: 1, data: {} },
  },
  {
    route: "PATCH /api/collections/:collection/contents/:id/slug",
    path: "/api/collections/missing/contents/missing/slug",
    body: { slug: "renamed" },
  },
  {
    route: "POST /api/collections/:collection/contents/:id/publish",
    path: "/api/collections/missing/contents/missing/publish",
    body: { version: 1 },
  },
  {
    route: "POST /api/collections/:collection/contents/:id/unpublish",
    path: "/api/collections/missing/contents/missing/unpublish",
    body: { version: 1 },
  },
  {
    route: "DELETE /api/collections/:collection/contents/:id",
    path: "/api/collections/missing/contents/missing",
  },
  { route: "GET /api/settings" },
  { route: "PATCH /api/settings", body: { maxMediaSize: 1_048_576 } },
  { route: "GET /api/media" },
  { route: "GET /api/media/:id", path: "/api/media/missing" },
  { route: "GET /api/media/:id/file", path: "/api/media/missing/file" },
  { route: "DELETE /api/media/:id", path: "/api/media/missing" },
  {
    route: "POST /api/media",
    path: "/api/media?filename=a.png&width=1&height=1",
    body: {},
    headers: { "Content-Length": "2" },
  },
];

/** 権限を確かめないルート。自分の情報を読むだけ */
const unguardedRoutes = ["GET /api/me"];

describe("管理 API の権限", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
  });

  it("すべてのルートが、権限を確かめるルートか、確かめないルートの表にある", async () => {
    opened = await createTestAdminApp();

    const registered = new Set(
      opened.app.routes
        .map(({ method, path }) => `${method} ${path}`)
        // 認証のミドルウェア（app.use()）。ALL をまとめて外すと、.all() で足したルートを見落とす
        .filter((route) => route !== "ALL /api/*"),
    );

    expect(registered).toEqual(
      new Set([...guardedRoutes.map(({ route }) => route), ...unguardedRoutes]),
    );
  });

  it.each(guardedRoutes)(
    "$route は、許されていない役割なら 403 の forbidden にする",
    async ({ route, path, body, headers }) => {
      opened = await createTestAdminApp();
      // 初めてのリクエストでは管理者として登録されるので、何も許していない役割の編集者を先に入れておく
      await opened.adapters.repositories.editors.insertIfAbsent({
        id: "0194a000-0000-7000-8000-000000000009",
        ...TEST_IDENTITY,
        role: "viewer",
        createdAt: TEST_NOW,
      });
      const [method, routePath = ""] = route.split(" ");

      const res = await opened.app.request(path ?? routePath, {
        method,
        ...(body && {
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify(body),
        }),
      });

      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        error: {
          code: "forbidden",
          message: "You do not have permission to perform this action.",
          details: {},
        },
      });
      expect(await opened.adapters.repositories.collections.list()).toEqual([]);
      expect(await opened.adapters.repositories.apiKeys.list()).toEqual([]);
    },
  );
});
