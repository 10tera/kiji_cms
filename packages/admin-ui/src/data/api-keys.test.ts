import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import { apiKeysQueryOptions, type ApiKeySummary } from "./api-keys";

describe("apiKeysQueryOptions", () => {
  it("GET /api/api-keys の一覧を返す。画面を離れたら取り消せるように signal を渡す", async () => {
    const apiKey: ApiKeySummary = {
      id: "0194a000-0000-7000-8000-0000000000a1",
      name: "本番サイト用",
      keyPrefix: "kiji_abcdefgh",
      createdAt: "2026-12-24T00:00:00.000Z",
      revokedAt: null,
    };
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({ apiKeys: [apiKey] }),
    );

    expect(
      await new QueryClient().fetchQuery(
        apiKeysQueryOptions(createAdminApiClient(fetchImpl)),
      ),
    ).toEqual([apiKey]);

    const [input, init] = fetchImpl.mock.calls[0] ?? [];
    expect(input).toBe("/api/api-keys");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
});
