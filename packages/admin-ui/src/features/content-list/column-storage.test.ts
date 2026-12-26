import { describe, expect, it } from "vitest";
import { loadColumns, saveColumns } from "./column-storage";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const blocked = () => {
  throw new Error("SecurityError");
};

describe("表示する列の保存", () => {
  it("コレクションごとに覚える", () => {
    const storage = memoryStorage();
    saveColumns("c1", { slug: false }, () => storage);
    expect(loadColumns("c1", () => storage)).toEqual({ slug: false });
    expect(loadColumns("c2", () => storage)).toBeUndefined();
  });

  it.each(["{", '{"slug":"no"}', "null"])(
    "壊れている値（%s）は、選んでいないものとして扱う",
    (value) => {
      const storage = memoryStorage();
      saveColumns("c1", {}, () => storage);
      for (const key of storage.items.keys()) {
        storage.items.set(key, value);
      }
      expect(loadColumns("c1", () => storage)).toBeUndefined();
    },
  );

  it("ストレージが使えなくても、例外にしない", () => {
    expect(loadColumns("c1", blocked)).toBeUndefined();
    expect(() => saveColumns("c1", {}, blocked)).not.toThrow();
  });
});
