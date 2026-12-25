import { describe, expect, it, vi } from "vitest";
import { reloadForLogin } from "./reload-for-login";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

describe("reloadForLogin", () => {
  it("初めてなら読み込み直す", () => {
    const reload = vi.fn<() => void>();
    expect(
      reloadForLogin({
        storage: memoryStorage(),
        now: () => 1_000_000,
        reload,
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("読み込み直してから 30 秒以内なら、もう一度は読み込み直さない（設定のミスで止まらなくなるのを防ぐ）", () => {
    const storage = memoryStorage();
    const reload = vi.fn<() => void>();
    reloadForLogin({ storage, now: () => 1_000_000, reload });

    expect(reloadForLogin({ storage, now: () => 1_029_999, reload })).toBe(
      false,
    );
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("30 秒たてば、また読み込み直す（あとでセッションが切れたとき）", () => {
    const storage = memoryStorage();
    const reload = vi.fn<() => void>();
    reloadForLogin({ storage, now: () => 1_000_000, reload });

    expect(reloadForLogin({ storage, now: () => 1_030_000, reload })).toBe(
      true,
    );
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("ストレージが使えなければ、止まらなくなるのを防げないので読み込み直さない（例外も投げない）", () => {
    const reload = vi.fn<() => void>();
    const storage = {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    };
    expect(reloadForLogin({ storage, now: () => 1_000_000, reload })).toBe(
      false,
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it("残っている値が数でなければ、初めてと同じに扱う", () => {
    const storage = memoryStorage();
    storage.setItem("kiji:reloaded-for-login-at", "not-a-number");
    const reload = vi.fn<() => void>();
    expect(reloadForLogin({ storage, now: () => 1_000_000, reload })).toBe(
      true,
    );
  });
});
