import { describe, expect, it, vi } from "vitest";
import { ensureTemporal } from "./temporal";

describe("ensureTemporal", () => {
  it("ネイティブの Temporal があれば polyfill を読み込まない", async () => {
    const load = vi.fn<() => Promise<void>>(() => Promise.resolve());
    await ensureTemporal({ Temporal: {} }, load);
    expect(load).not.toHaveBeenCalled();
  });

  it("Temporal がなければ polyfill を読み込み、読み込み終わるまで待つ", async () => {
    const order: string[] = [];
    const load = vi.fn<() => Promise<void>>(async () => {
      await Promise.resolve();
      order.push("loaded");
    });
    await ensureTemporal({}, load);
    order.push("after");
    expect(load).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["loaded", "after"]);
  });

  it("既定の読み込み（temporal-polyfill/global）が失敗せずに終わり、ネイティブの Temporal は上書きしない", async () => {
    // Temporal のない scope を渡して、既定の引数の読み込みを実際に動かす。Node 26 にはネイティブの Temporal が
    // あるので、polyfill はグローバルを変えないはず（ネイティブのないブラウザでの動きは E2E で確かめる）
    const native = globalThis.Temporal;
    await expect(ensureTemporal({})).resolves.toBeUndefined();
    expect(globalThis.Temporal).toBe(native);
  });
});
