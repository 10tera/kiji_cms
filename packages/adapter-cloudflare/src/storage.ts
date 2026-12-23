import type { Storage } from "@kiji/core";

// 保存時に Content-Type が付いていない・空だったオブジェクト（R2 のダッシュボードから直接上げたものなど）に使う
const FALLBACK_CONTENT_TYPE = "application/octet-stream";

/**
 * R2 のバインディングから `Storage` を作る（ADR 0007）。
 *
 * R2 の `put` に ReadableStream を渡すときは、長さが分かっている必要がある（リクエストの body で
 * Content-Length があるもの、FixedLengthStream など）。長さが分からないストリームは R2 が拒否する。
 */
export function createR2Storage(bucket: R2Bucket): Storage {
  return {
    async put(key, body, { contentType }) {
      await bucket.put(key, body, { httpMetadata: { contentType } });
    },
    async get(key) {
      const object = await bucket.get(key);
      if (!object) {
        return null;
      }
      return {
        body: object.body,
        // 空文字も補うので ?? ではなく || にしている
        contentType: object.httpMetadata?.contentType || FALLBACK_CONTENT_TYPE,
        size: object.size,
      };
    },
    async delete(key) {
      await bucket.delete(key);
    },
  };
}
