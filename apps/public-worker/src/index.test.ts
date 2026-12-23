import { describe, expect, it } from "vitest";
import type { Env } from "./adapters";
import worker from "./index";

// Worker の配線（アダプタの組み立てと api-public への受け渡し）を Node 上で確かめる。
// D1・R2 はこのテストでは呼ばれないので、中身のない偽物を渡す
function createEnv(): Env {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テストで呼ばれないバインディングの偽物
  const unused = {} as unknown as D1Database & R2Bucket;
  return { DB: unused, MEDIA: unused };
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- このテストでは waitUntil などを使わない
const ctx = {} as ExecutionContext;

async function fetchWorker(url: string, init?: RequestInit) {
  // workers-types の Request と Web 標準の Request は型が少し違うので、Worker が受け取る型に合わせる
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 実行時は同じ Request
  const request = new Request(url, init) as Parameters<typeof worker.fetch>[0];
  return worker.fetch(request, createEnv(), ctx);
}

describe("public-worker", () => {
  it("GET でも未定義のパスは 404 を返す", async () => {
    const response = await fetchWorker("https://api.example.com/v1/posts");
    expect(response.status).toBe(404);
  });

  it("書き込みのメソッドは 405 を返す（公開 API は読み取り専用）", async () => {
    const response = await fetchWorker("https://api.example.com/v1/posts", {
      method: "POST",
    });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD, OPTIONS");
  });
});
