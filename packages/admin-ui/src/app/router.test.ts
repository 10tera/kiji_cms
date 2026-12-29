import { createMemoryHistory } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
// 隣のファイルだが、`@/` のエイリアスが Vitest でも解決できること（vitest.config.mts の resolve.tsconfigPaths）を
// 確かめるために、あえて `@/` で import する
import { createQueryClient } from "@/app/query-client";
import { createAppRouter } from "@/app/router";

async function loadAt(path: string) {
  const router = createAppRouter({
    queryClient: createQueryClient(),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  return router;
}

describe("createAppRouter", () => {
  it("/ でダッシュボードのルートに一致する", async () => {
    const router = await loadAt("/");
    const ids = router.state.matches.map((m) => m.routeId);
    expect(ids).toEqual(["__root__", "/"]);
  });

  it("/collections でコレクションの一覧のルートに一致する", async () => {
    const router = await loadAt("/collections");
    const ids = router.state.matches.map((m) => m.routeId);
    expect(ids).toEqual(["__root__", "/collections/"]);
  });

  it("/collections/:collection/schema でフィールドの定義のルートに一致する", async () => {
    const router = await loadAt("/collections/blogs/schema");
    const match = router.state.matches.at(-1);
    expect(match?.routeId).toBe("/collections/$collection/schema");
    expect(match?.params).toEqual({ collection: "blogs" });
  });

  it.each([
    ["/collections/blogs", "/collections/$collection/"],
    ["/collections/blogs/new", "/collections/$collection/new"],
    [
      "/collections/blogs/0194a000-0000-7000-8000-0000000000d1",
      "/collections/$collection/$id",
    ],
  ])("%s でコンテンツの画面のルートに一致する", async (path, routeId) => {
    const router = await loadAt(path);
    expect(router.state.matches.at(-1)?.routeId).toBe(routeId);
  });

  it("/settings で設定のルートに一致する", async () => {
    const router = await loadAt("/settings");
    const ids = router.state.matches.map((m) => m.routeId);
    expect(ids).toEqual(["__root__", "/settings/"]);
  });

  it("存在しないパスではルートのレイアウトにだけ一致する", async () => {
    const router = await loadAt("/no-such-page");
    // 子のルートに一致しないので、ルートの notFoundComponent が表示される
    expect(router.state.matches.map((m) => m.routeId)).toEqual(["__root__"]);
  });
});
