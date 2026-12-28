import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import { UnsupportedTimeZoneError } from "@/shared/lib/time-zone-error";
import { maxMediaSizeQueryOptions, settingsQueryOptions } from "./settings";

function read(timeZone: string) {
  const fetchImpl = vi.fn<typeof fetch>(async () =>
    Response.json({ timeZone }),
  );
  const observer = new QueryObserver(
    new QueryClient(),
    settingsQueryOptions(createAdminApiClient(fetchImpl)),
  );
  return { fetchImpl, result: observer.refetch() };
}

describe("settingsQueryOptions", () => {
  it("GET /api/settings の設定を返す。画面を離れたら取り消せるように signal を渡す", async () => {
    const { fetchImpl, result } = read("America/New_York");
    expect((await result).data).toEqual({ timeZone: "America/New_York" });
    const [input, init] = fetchImpl.mock.calls[0] ?? [];
    expect(input).toBe("/api/settings");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("ブラウザが知らないタイムゾーンなら、やり直さずに失敗にする", async () => {
    const { fetchImpl, result } = read("Mars/Olympus");
    expect((await result).error).toBeInstanceOf(UnsupportedTimeZoneError);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});

describe("maxMediaSizeQueryOptions", () => {
  it("上限だけを返す。ブラウザが知らないタイムゾーンでも読める", async () => {
    const client = createAdminApiClient(async () =>
      Response.json({ timeZone: "Mars/Olympus", maxMediaSize: 1_048_576 }),
    );
    const observer = new QueryObserver(
      new QueryClient(),
      maxMediaSizeQueryOptions(client),
    );
    expect((await observer.refetch()).data).toBe(1_048_576);
  });
});
