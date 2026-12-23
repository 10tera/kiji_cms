import { describe, expect, it, vi } from "vitest";
import type { Storage, StoredObject } from "../domain/adapters";
import { readOnlyStorage } from "./read-only-storage";

const READ_ONLY_MESSAGE = "このストレージは読み取り専用です";

function createStorage() {
  const object: StoredObject = {
    body: new ReadableStream(),
    contentType: "text/plain",
    size: 5,
  };
  const get = vi.fn<Storage["get"]>(async () => object);
  const put = vi.fn<Storage["put"]>(async () => {});
  const del = vi.fn<Storage["delete"]>(async () => {});
  const storage: Storage = { get, put, delete: del };
  return { storage, object, get, put, del };
}

describe("readOnlyStorage", () => {
  it("get は元のストレージに渡す", async () => {
    const { storage, object, get } = createStorage();
    expect(await readOnlyStorage(storage).get("a.txt")).toBe(object);
    expect(get).toHaveBeenCalledWith("a.txt");
  });

  it("put は投げ、元のストレージに書き込まない", async () => {
    const { storage, put } = createStorage();
    await expect(
      readOnlyStorage(storage).put("a.txt", new ArrayBuffer(0), {
        contentType: "text/plain",
      }),
    ).rejects.toThrow(READ_ONLY_MESSAGE);
    expect(put).not.toHaveBeenCalled();
  });

  it("delete は投げ、元のストレージから消さない", async () => {
    const { storage, del } = createStorage();
    await expect(readOnlyStorage(storage).delete("a.txt")).rejects.toThrow(
      READ_ONLY_MESSAGE,
    );
    expect(del).not.toHaveBeenCalled();
  });
});
