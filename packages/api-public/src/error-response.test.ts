import type { ServiceError } from "@kiji/core/public";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import {
  type ErrorMapping,
  errorResponse,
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
