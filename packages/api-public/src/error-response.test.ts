import type { ServiceError } from "@kiji/core/public";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ErrorMapping,
  errorResponse,
  handleUnexpectedError,
  serviceErrorResponse,
} from "./error-response";

type FindError =
  | ServiceError<"not_found">
  | (ServiceError<"media_in_use"> & {
      readonly details: { readonly usages: readonly string[] };
    });

const findErrors: ErrorMapping<FindError["code"]> = {
  not_found: { status: 404, message: "The item was not found." },
  media_in_use: { status: 409, message: "The media is in use." },
};

function appRespondingWith(error: FindError) {
  return new Hono().get("/", (c) => serviceErrorResponse(c, error, findErrors));
}

function appThrowing(error: Error) {
  const app = new Hono().post("/items/:id", () => {
    throw error;
  });
  app.onError(handleUnexpectedError);
  return app;
}

describe("errorResponse", () => {
  it("ステータスと { error: { code, message, details } } の本文を返す", async () => {
    const app = new Hono().get("/", (c) =>
      errorResponse(c, 400, "invalid_request", "Bad request.", {
        field: "title",
      }),
    );

    const res = await app.request("/");

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "invalid_request",
        message: "Bad request.",
        details: { field: "title" },
      },
    });
  });

  it("details を省くと空のオブジェクトにする", async () => {
    const app = new Hono().get("/", (c) =>
      errorResponse(c, 401, "unauthenticated", "Authentication required."),
    );

    const res = await app.request("/");

    expect(await res.json()).toEqual({
      error: {
        code: "unauthenticated",
        message: "Authentication required.",
        details: {},
      },
    });
  });
});

describe("serviceErrorResponse", () => {
  it("失敗の code から、表のステータスと message を使う", async () => {
    const res = await appRespondingWith({ code: "not_found" }).request("/");

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: {
        code: "not_found",
        message: "The item was not found.",
        details: {},
      },
    });
  });

  it("失敗の details を応答の details にする", async () => {
    const res = await appRespondingWith({
      code: "media_in_use",
      details: { usages: ["content-1"] },
    }).request("/");

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: {
        code: "media_in_use",
        message: "The media is in use.",
        details: { usages: ["content-1"] },
      },
    });
  });

  it("表に書いていない code があると型エラーになる", () => {
    // @ts-expect-error media_in_use の行がない
    const incomplete: ErrorMapping<FindError["code"]> = {
      not_found: { status: 404, message: "The item was not found." },
    };

    expect(Object.keys(incomplete)).toEqual(["not_found"]);
  });

  it("code が string に広がった失敗を渡すと型エラーになる（空の表でも通ってしまうため）", () => {
    const wide: ServiceError<string> = { code: "anything" };

    const app = new Hono().get("/", (c) =>
      // @ts-expect-error code が string に広がっている
      serviceErrorResponse(c, wide, {}),
    );

    expect(app.routes).toHaveLength(1);
  });
});

describe("handleUnexpectedError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("500 の internal_error にし、例外の内容を応答に入れない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await appThrowing(new Error("内部の情報")).request("/items/1", {
      method: "POST",
    });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: {
        code: "internal_error",
        message: "An unexpected error occurred.",
        details: {},
      },
    });
  });

  it("メソッド・パス・例外と原因をログに残し、ヘッダー・クエリ文字列・本文は残さない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("失敗", { cause: new Error("原因") });

    await appThrowing(error).request("/items/1?q=secret-query", {
      method: "POST",
      headers: { Authorization: "Bearer secret-header" },
      body: "secret-body",
    });

    expect(log).toHaveBeenCalledExactlyOnceWith({
      message: "Unexpected error",
      method: "POST",
      path: "/items/1",
      errors: [
        expect.objectContaining({ message: "失敗", stack: error.stack }),
        expect.objectContaining({ message: "原因" }),
      ],
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });

  it("Hono が応答を決めて投げた例外は、その応答のまま返し、ログに残さない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await appThrowing(
      new HTTPException(400, { message: "Malformed" }),
    ).request("/items/1", { method: "POST" });

    expect(res.status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });
});
