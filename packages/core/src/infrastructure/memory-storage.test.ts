import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "./memory-storage";

const text = (value: string) => new TextEncoder().encode(value);

describe("createMemoryStorage", () => {
  it("保存したものを、種類と大きさと一緒に取り出せる", async () => {
    const storage = createMemoryStorage();
    await storage.put("a.txt", text("hello").buffer, {
      contentType: "text/plain",
    });

    const object = await storage.get("a.txt");

    expect(object?.contentType).toBe("text/plain");
    expect(object?.size).toBe(5);
    expect(await new Response(object?.body).text()).toBe("hello");
  });

  it("ストリームも保存できる", async () => {
    const storage = createMemoryStorage();
    await storage.put("b.txt", new Response("stream").body ?? text("").buffer, {
      contentType: "text/plain",
    });

    expect(await new Response((await storage.get("b.txt"))?.body).text()).toBe(
      "stream",
    );
  });

  it("ないキーは null、消したキーも null", async () => {
    const storage = createMemoryStorage();
    expect(await storage.get("none")).toBeNull();

    await storage.put("c.txt", text("x").buffer, { contentType: "text/plain" });
    await storage.delete("c.txt");

    expect(await storage.get("c.txt")).toBeNull();
  });

  it("保存したあとに元のバッファを書き換えても、中身は変わらない", async () => {
    const storage = createMemoryStorage();
    const bytes = text("abc");
    await storage.put("d.txt", bytes.buffer, { contentType: "text/plain" });

    bytes[0] = 0x7a; // "z"

    expect(await new Response((await storage.get("d.txt"))?.body).text()).toBe(
      "abc",
    );
  });

  it("作るたびに別の保存先になる", async () => {
    const first = createMemoryStorage();
    await first.put("e.txt", text("x").buffer, { contentType: "text/plain" });

    expect(await createMemoryStorage().get("e.txt")).toBeNull();
  });
});
