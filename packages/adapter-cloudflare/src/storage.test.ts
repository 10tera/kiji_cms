import { describe, expect, it } from "vitest";
import { createR2Storage } from "./storage";

// R2 の本物は workerd でしか動かないので、put・get・delete だけを持つメモリ上の偽物で確かめる
function createFakeR2() {
  const objects = new Map<
    string,
    { bytes: Uint8Array; contentType?: string }
  >();
  // put に渡された値をそのまま記録する（ストリームを読み替えずに R2 へ渡しているかを確かめるため）
  const received: unknown[] = [];
  const bucket = {
    put: async (
      key: string,
      value: ReadableStream | ArrayBuffer,
      options?: { httpMetadata?: { contentType?: string } },
    ) => {
      received.push(value);
      const bytes = new Uint8Array(await new Response(value).arrayBuffer());
      objects.set(key, {
        bytes,
        contentType: options?.httpMetadata?.contentType,
      });
      return {};
    },
    get: async (key: string) => {
      const object = objects.get(key);
      if (!object) {
        return null;
      }
      return {
        body: new Response(object.bytes).body,
        size: object.bytes.byteLength,
        // 本物の R2 と同じく、保存したときの値（空文字や undefined も）をそのまま返す
        httpMetadata: { contentType: object.contentType },
      };
    },
    delete: async (key: string) => {
      objects.delete(key);
    },
  };
  // 偽物は R2Bucket の一部のメソッドしか持たないので、型を合わせるために変換する
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テスト用の偽物で、createR2Storage が呼ぶメソッドだけを実装している
  return { bucket: bucket as unknown as R2Bucket, received };
}

const encode = (text: string) => new TextEncoder().encode(text).buffer;

describe("createR2Storage", () => {
  it("put したものを get で取り出せる（Content-Type と大きさも返す）", async () => {
    const { bucket } = createFakeR2();
    const storage = createR2Storage(bucket);

    await storage.put("media/a.txt", encode("こんにちは"), {
      contentType: "text/plain; charset=utf-8",
    });
    const object = await storage.get("media/a.txt");

    expect(object?.contentType).toBe("text/plain; charset=utf-8");
    expect(object?.size).toBe(15);
    expect(await new Response(object?.body).text()).toBe("こんにちは");
  });

  // 本物の R2 は長さの分からないストリームを拒否するが、偽物ではそれを再現できない。
  // ここでは、受け取ったストリームを読み替えずにそのまま R2 に渡すことだけを確かめる。
  // 長さの分かるストリーム（リクエストの body など）で本当に保存できるかは、Workers 上のテスト
  // （@cloudflare/vitest-plugin。TODO.md「アダプタを workerd 上でも確かめる」）で確かめる
  it("ReadableStream は読み替えずにそのまま R2 の put に渡す", async () => {
    const { bucket, received } = createFakeR2();
    const stream = new Blob(["stream"]).stream();

    await createR2Storage(bucket).put("media/b.txt", stream, {
      contentType: "text/plain",
    });

    expect(received).toHaveLength(1);
    expect(received[0]).toBe(stream);
  });

  it("ないキーは null を返す", async () => {
    const storage = createR2Storage(createFakeR2().bucket);
    expect(await storage.get("media/none")).toBeNull();
  });

  it("Content-Type がない・空のオブジェクトは application/octet-stream として返す", async () => {
    const { bucket } = createFakeR2();
    await bucket.put("media/raw", encode("x"));
    const object = await createR2Storage(bucket).get("media/raw");
    expect(object?.contentType).toBe("application/octet-stream");

    await bucket.put("media/empty", encode("x"), {
      httpMetadata: { contentType: "" },
    });
    const empty = await createR2Storage(bucket).get("media/empty");
    expect(empty?.contentType).toBe("application/octet-stream");
  });

  it("delete したものは取り出せなくなる", async () => {
    const { bucket } = createFakeR2();
    const storage = createR2Storage(bucket);
    await storage.put("media/c", encode("x"), { contentType: "text/plain" });

    await storage.delete("media/c");

    expect(await storage.get("media/c")).toBeNull();
  });
});
