import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import {
  contentListKey,
  contentQueryOptions,
  contentsQueryOptions,
  lastPageOf,
} from "./contents";

const respondWith = (body: object) =>
  vi.fn<typeof fetch>(async () => Response.json(body));

describe("contentsQueryOptions", () => {
  it("指定したページと状態で取り、一覧のキーを無効にすると一緒に無効になる", async () => {
    const page = { contents: [], totalCount: 0, page: 2, limit: 20 };
    const fetchImpl = respondWith(page);
    const queryClient = new QueryClient();
    const options = contentsQueryOptions(
      "blogs",
      { page: 2, status: "draft" },
      createAdminApiClient(fetchImpl),
    );

    expect(await queryClient.fetchQuery(options)).toEqual(page);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "/api/collections/blogs/contents?page=2&status=draft",
    );

    await queryClient.invalidateQueries({ queryKey: contentListKey("blogs") });
    expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(
      true,
    );
  });
});

describe("lastPageOf", () => {
  it.each([
    [0, 1],
    [20, 1],
    [21, 2],
    [40, 2],
  ])("20 件ずつで全 %i 件なら、最後は %i ページ目", (totalCount, last) => {
    expect(lastPageOf({ totalCount, limit: 20 })).toBe(last);
  });
});

describe("contentQueryOptions", () => {
  it("1 件を ID で取る", async () => {
    const fetchImpl = respondWith({ id: "c1" });

    await new QueryClient().fetchQuery(
      contentQueryOptions("blogs", "c1", createAdminApiClient(fetchImpl)),
    );

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "/api/collections/blogs/contents/c1",
    );
  });
});
