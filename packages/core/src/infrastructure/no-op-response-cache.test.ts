import { describe, expect, it } from "vitest";
import { noOpResponseCache } from "./no-op-response-cache";

describe("noOpResponseCache", () => {
  it("put しても get は常に null を返す（キャッシュしない）", async () => {
    await noOpResponseCache.put("/v1/posts", new Response("cached"));
    expect(await noOpResponseCache.get("/v1/posts")).toBeNull();
  });

  it("delete は何もせずに終わる", async () => {
    await expect(
      noOpResponseCache.delete("/v1/posts"),
    ).resolves.toBeUndefined();
  });
});
