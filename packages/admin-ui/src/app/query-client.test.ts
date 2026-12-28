import { onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { createQueryClient, shouldRetry } from "./query-client";

afterEach(() => onlineManager.setOnline(true));

describe("createQueryClient", () => {
  it("取得で 401 を受けたら、認証切れの処理を呼ぶ", async () => {
    const onUnauthenticated = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthenticated });

    await expect(
      client.fetchQuery({
        queryKey: ["me"],
        queryFn: () =>
          Promise.reject(new ApiError(401, "unauthenticated", "x")),
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it("保存（mutation）で 401 を受けても、認証切れの処理を呼ぶ", async () => {
    const onUnauthenticated = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthenticated });
    const mutation = client.getMutationCache().build(client, {
      mutationFn: () => Promise.reject(new ApiError(401, undefined, "x")),
    });

    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it("読み込み直さないと決めた保存で 401 を受けても、認証切れの処理を呼ばない（ADR 0030）", async () => {
    const onUnauthenticated = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthenticated });
    const mutation = client.getMutationCache().build(client, {
      mutationFn: () => Promise.reject(new ApiError(401, undefined, "x")),
      meta: { keepPageOnUnauthenticated: true },
    });

    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });

  it("読み込み直さないと決めた取得で 401 を受けても、認証切れの処理を呼ばない（ADR 0030）", async () => {
    const onUnauthenticated = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthenticated });

    await expect(
      client.fetchQuery({
        queryKey: ["media"],
        queryFn: () => Promise.reject(new ApiError(401, undefined, "x")),
        meta: { keepPageOnUnauthenticated: true },
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });

  it("取得の既定のやり直しに shouldRetry を使う（fetchQuery は既定でやり直さないので、設定そのものを確かめる）", () => {
    expect(createQueryClient().getDefaultOptions().queries?.retry).toBe(
      shouldRetry,
    );
  });

  it("オフラインでも、保存は待たずにすぐ失敗させ、つながったあとで勝手に送らない", async () => {
    onlineManager.setOnline(false);
    const client = createQueryClient();
    client.mount();
    const save = vi.fn<() => Promise<never>>(() =>
      Promise.reject(new NetworkError(new TypeError("x"))),
    );
    const mutation = client
      .getMutationCache()
      .build(client, { mutationFn: save });

    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(
      NetworkError,
    );
    onlineManager.setOnline(true);
    await client.resumePausedMutations();
    expect(save).toHaveBeenCalledTimes(1);
    client.unmount();
  });

  it("401 以外のエラーでは、認証切れの処理を呼ばない", async () => {
    const onUnauthenticated = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthenticated });

    await expect(
      client.fetchQuery({
        queryKey: ["content"],
        queryFn: () => Promise.reject(new ApiError(404, "not_found", "x")),
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });
});

describe("shouldRetry", () => {
  it("4xx はやり直さない", () => {
    expect(shouldRetry(0, new ApiError(401, undefined, "x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(409, "version_conflict", "x"))).toBe(
      false,
    );
  });

  it("5xx・408・429 と通信の失敗は 3 回までやり直す", () => {
    expect(shouldRetry(0, new ApiError(503, undefined, "x"))).toBe(true);
    expect(shouldRetry(0, new ApiError(408, undefined, "x"))).toBe(true);
    expect(shouldRetry(0, new ApiError(429, undefined, "x"))).toBe(true);
    const offline = new NetworkError(new TypeError("Failed to fetch"));
    expect(shouldRetry(2, offline)).toBe(true);
    expect(shouldRetry(3, offline)).toBe(false);
  });
});
