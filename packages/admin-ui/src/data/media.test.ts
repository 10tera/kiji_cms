import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import {
  mediaFileUrl,
  mediaListKey,
  mediaListQueryOptions,
  mediaQueryOptions,
} from "./media";

const respondWith = (body: object) =>
  vi.fn<typeof fetch>(async () => Response.json(body));

it("一覧の指定したページを取り、一覧のキーを無効にすると一緒に無効になる", async () => {
  const page = { media: [], totalCount: 0, page: 2, limit: 20 };
  const fetchImpl = respondWith(page);
  const queryClient = new QueryClient();
  const options = mediaListQueryOptions(2, createAdminApiClient(fetchImpl));

  expect(await queryClient.fetchQuery(options)).toEqual(page);
  expect(fetchImpl.mock.calls[0]?.[0]).toBe("/api/media?page=2");

  await queryClient.invalidateQueries({ queryKey: mediaListKey });
  expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(true);
});

it("1 件を ID で取る", async () => {
  const fetchImpl = respondWith({ id: "m1" });
  await new QueryClient().fetchQuery(
    mediaQueryOptions("m1", createAdminApiClient(fetchImpl)),
  );
  expect(fetchImpl.mock.calls[0]?.[0]).toBe("/api/media/m1");
});

it("画像の URL は、管理 API のパスになる", () => {
  expect(mediaFileUrl("m1")).toBe("/api/media/m1/file");
});
