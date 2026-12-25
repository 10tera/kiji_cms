import type { Storage, StoredObject } from "../domain/adapters";

/**
 * メモリ上に保存する `Storage`。API のリクエスト単位のテスト（ADR 0019）で R2 の代わりに使う。
 * どの環境でも同じなので core に置く。作るたびに空の別の保存先になる。
 *
 * R2 と違い、長さの分からないストリームも受け付ける（長さを確かめる手段がないため）。
 * R2 の動きは adapter-cloudflare の workerd のテストで確かめる
 */
export function createMemoryStorage(): Storage {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  return {
    async put(key, body, { contentType }) {
      // 渡したあとに呼んだ側がバッファを書き換えても、保存した中身が変わらないように写す
      const bytes =
        body instanceof ArrayBuffer
          ? new Uint8Array(body.slice(0))
          : new Uint8Array(await new Response(body).arrayBuffer());
      objects.set(key, { bytes, contentType });
    },
    async get(key): Promise<StoredObject | null> {
      const object = objects.get(key);
      if (!object) return null;
      const bytes = object.bytes.slice();
      return {
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        contentType: object.contentType,
        size: bytes.byteLength,
      };
    },
    async delete(key) {
      objects.delete(key);
    },
  };
}
