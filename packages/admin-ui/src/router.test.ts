import { createMemoryHistory } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { createQueryClient } from "./query-client";
import { createAppRouter } from "./router";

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

  it("存在しないパスではルートのレイアウトにだけ一致する", async () => {
    const router = await loadAt("/no-such-page");
    // 子のルートに一致しないので、ルートの notFoundComponent が表示される
    expect(router.state.matches.map((m) => m.routeId)).toEqual(["__root__"]);
  });
});
