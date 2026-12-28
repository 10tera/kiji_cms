import {
  onlineManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { untilOffline } from "./until-offline";

const never = new Promise<void>(() => {});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("untilOffline", () => {
  it("つながっている間は、取り直しが終わるまで待つ", async () => {
    const refetched = vi.fn<() => void>();
    const refetching = new Promise((resolve) => {
      setTimeout(resolve, 10);
    }).then(refetched);
    await untilOffline(refetching);
    expect(refetched).toHaveBeenCalledOnce();
  });

  it("取り直しに失敗しても、例外を投げずに終わる", async () => {
    await expect(
      untilOffline(Promise.reject(new Error("x"))),
    ).resolves.toBeUndefined();
  });

  it("終わったら、オンラインかどうかを見るのをやめる", async () => {
    await untilOffline(Promise.resolve());
    expect(onlineManager.hasListeners()).toBe(false);
    onlineManager.setOnline(false);
    await untilOffline(never);
    expect(onlineManager.hasListeners()).toBe(false);
  });

  it("待つのをやめても、止まった取り直しは残り、つながると最新の内容になる", async () => {
    const queryClient = new QueryClient();
    queryClient.mount();
    const queryKey = ["list"];
    const observer = new QueryObserver(queryClient, {
      queryKey,
      queryFn: vi
        .fn<() => Promise<string>>(async () => "最新")
        .mockImplementationOnce(async () => {
          onlineManager.setOnline(false);
          throw new Error("x");
        }),
      initialData: "前の内容",
      staleTime: Number.POSITIVE_INFINITY,
      // ブラウザの外では、既定だとやり直さない
      retry: 3,
      retryDelay: 1,
    });
    const unsubscribe = observer.subscribe(vi.fn());

    await untilOffline(queryClient.invalidateQueries({ queryKey }));
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().fetchStatus).toBe("paused"),
    );
    expect(observer.getCurrentResult().data).toBe("前の内容");

    onlineManager.setOnline(true);
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toBe("最新"),
    );
    unsubscribe();
    queryClient.unmount();
  });

  it("途中でオフラインになったら、待つのをやめる", async () => {
    const waiting = untilOffline(never);
    onlineManager.setOnline(false);
    await expect(waiting).resolves.toBeUndefined();
  });

  it("はじめからオフラインなら、待たない", async () => {
    onlineManager.setOnline(false);
    await expect(untilOffline(never)).resolves.toBeUndefined();
  });
});
