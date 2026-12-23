import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createR2Storage } from "./storage";

// Miniflare のローカルの R2 で、createR2Storage が実際に動くかを確かめる（偽物での確認は storage.test.ts）
describe("createR2Storage (workerd)", () => {
  it("put したものを get で取り出せる（Content-Type と大きさも返す）", async () => {
    const storage = createR2Storage(env.MEDIA);
    await storage.put("a.txt", new TextEncoder().encode("hello").buffer, {
      contentType: "text/plain",
    });

    const object = await storage.get("a.txt");
    expect(object?.contentType).toBe("text/plain");
    expect(object?.size).toBe(5);
    expect(await new Response(object?.body).text()).toBe("hello");
  });

  it("リクエストの body（長さの決まったストリーム）を保存できる", async () => {
    const storage = createR2Storage(env.MEDIA);
    const request = new Request("https://admin.example.com/api/media", {
      method: "PUT",
      body: "streamed",
    });
    if (!request.body) {
      throw new Error("リクエストの body がない");
    }

    await storage.put("b.txt", request.body, { contentType: "text/plain" });

    const object = await storage.get("b.txt");
    expect(await new Response(object?.body).text()).toBe("streamed");
  });

  it("FixedLengthStream で長さを決めたストリームを保存できる", async () => {
    const storage = createR2Storage(env.MEDIA);
    const bytes = new TextEncoder().encode("fixed");
    const { readable, writable } = new FixedLengthStream(bytes.byteLength);
    const writer = writable.getWriter();
    void writer.write(bytes);
    void writer.close();

    await storage.put("f.txt", readable, { contentType: "text/plain" });

    const object = await storage.get("f.txt");
    expect(await new Response(object?.body).text()).toBe("fixed");
  });

  // R2 の制約（core の Storage と createR2Storage のコメントに書いたもの）を固定する。
  // これが通らなくなったら、長さの分からないストリームも保存できるようになったか確かめて、コメントを直す。
  // エラーの文言（Miniflare のもの）の一部で確かめているので、文言が変わっただけでも落ちる
  it("長さの分からないストリームは R2 が拒否する", async () => {
    const storage = createR2Storage(env.MEDIA);
    const { readable, writable } = new TransformStream<Uint8Array>();
    const writer = writable.getWriter();
    void writer.write(new TextEncoder().encode("unknown length"));
    void writer.close();

    await expect(
      storage.put("e.txt", readable, { contentType: "text/plain" }),
    ).rejects.toThrow("known length");
  });

  it("Content-Type を付けずに保存されたオブジェクトは application/octet-stream として返す", async () => {
    // R2 のダッシュボードから直接上げたものなど、createR2Storage を通らずに保存されたものを想定する
    await env.MEDIA.put("c.bin", new Uint8Array([1, 2, 3]));

    const object = await createR2Storage(env.MEDIA).get("c.bin");
    expect(object?.contentType).toBe("application/octet-stream");
  });

  it("delete したものは取り出せなくなり、ないキーは null を返す", async () => {
    const storage = createR2Storage(env.MEDIA);
    await storage.put("d.txt", new ArrayBuffer(1), {
      contentType: "text/plain",
    });

    await storage.delete("d.txt");

    expect(await storage.get("d.txt")).toBeNull();
  });
});
