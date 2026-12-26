import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  isUnauthenticated,
  NetworkError,
} from "@/shared/lib/api-error";
import { createAdminApiClient } from "./admin-api";

const me = {
  id: "0194a000-0000-7000-8000-000000000001",
  email: "editor@example.com",
  role: "admin",
  actions: ["collection:read"],
} as const;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createAdminApiClient", () => {
  it("GET /api/me を同じオリジンのパスで呼び、本文を返す", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(me));
    const client = createAdminApiClient(fetchImpl);

    const res = await client.api.me.$get();
    const body = await res.json();

    expect(body).toEqual(me);
    // AdminApp から引いた型が付いている（ルートの型が載っていなければ、ここで型エラーになる）
    const role: "admin" | "editor" | "viewer" = body.role;
    expect(role).toBe("admin");
    const [input, init] = fetchImpl.mock.calls[0] ?? [];
    // hc は、ベースの "/" とルートのパスをつないだ文字列を渡す
    expect(input).toBe("/api/me");
    expect(init?.method).toBe("GET");
  });

  it("成功しなかった応答は、本文の code を持つ ApiError にする", async () => {
    const client = createAdminApiClient(async () =>
      jsonResponse(
        {
          error: {
            code: "unauthenticated",
            message: "Authentication required.",
            details: {},
          },
        },
        401,
      ),
    );

    const error = await client.api.me.$get().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: "unauthenticated" });
    expect(isUnauthenticated(error)).toBe(true);
  });

  it("管理 API に届かなかったら NetworkError にする", async () => {
    const cause = new TypeError("Failed to fetch");
    const client = createAdminApiClient(async () => {
      throw cause;
    });

    const error = await client.api.me.$get().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(NetworkError);
    expect(error).toMatchObject({ cause });
  });

  it("取り消したリクエストは NetworkError に包まず、取り消しの理由をそのまま投げる", async () => {
    // 本物の fetch と同じく、signal が取り消されたら、その理由で失敗する
    const client = createAdminApiClient(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason);
          });
        }),
    );
    const controller = new AbortController();

    const pending = client.api.me
      .$get(undefined, { init: { signal: controller.signal } })
      .catch((caught: unknown) => caught);
    controller.abort("画面を離れた");

    expect(await pending).toBe("画面を離れた");
  });

  it("fetch が AbortError を投げたら、NetworkError に包まずにそのまま投げる", async () => {
    const abort = new DOMException("The operation was aborted.", "AbortError");
    const client = createAdminApiClient(async () => {
      throw abort;
    });

    const error = await client.api.me.$get().catch((caught: unknown) => caught);

    expect(error).toBe(abort);
  });
});
