import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import {
  type CollectionDetail,
  collectionQueryOptions,
  collectionsQueryOptions,
  type CollectionSummary,
} from "./collections";

const blogs: CollectionSummary = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
};

function fetchWith(fetchImpl: typeof fetch) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return queryClient.fetchQuery(
    collectionsQueryOptions(createAdminApiClient(fetchImpl)),
  );
}

describe("collectionsQueryOptions", () => {
  it("GET /api/collections の一覧を返す。画面を離れたら取り消せるように signal を渡す", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({ collections: [blogs] }),
    );

    expect(await fetchWith(fetchImpl)).toEqual([blogs]);

    const [input, init] = fetchImpl.mock.calls[0] ?? [];
    expect(input).toBe("/api/collections");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("失敗した応答は、code を持つ ApiError のまま伝える", async () => {
    const result = fetchWith(async () =>
      Response.json(
        { error: { code: "forbidden", message: "x", details: {} } },
        { status: 403 },
      ),
    );

    await expect(result).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      code: "forbidden",
    });
  });
});

describe("collectionQueryOptions", () => {
  it("GET /api/collections/:collection を、フィールド定義と一緒に返す", async () => {
    const detail: CollectionDetail = {
      ...blogs,
      retiredFieldIds: [],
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
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(detail));
    const queryClient = new QueryClient();

    expect(
      await queryClient.fetchQuery(
        collectionQueryOptions("blogs", createAdminApiClient(fetchImpl)),
      ),
    ).toEqual(detail);

    const [input, init] = fetchImpl.mock.calls[0] ?? [];
    expect(input).toBe("/api/collections/blogs");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("一覧を無効にすると、一緒に無効になる", async () => {
    const queryClient = new QueryClient();
    const { queryKey } = collectionQueryOptions("blogs");
    queryClient.setQueryData(queryKey, {
      ...blogs,
      fields: [],
      retiredFieldIds: [],
    });

    await queryClient.invalidateQueries({
      queryKey: collectionsQueryOptions().queryKey,
    });

    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
  });
});
