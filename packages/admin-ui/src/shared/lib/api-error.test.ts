import { describe, expect, it } from "vitest";
import { ApiError, apiErrorFrom, isUnauthenticated } from "./api-error";

describe("apiErrorFrom", () => {
  it("管理 API のエラーの本文から、ステータス・code・message・details を読む", async () => {
    const response = Response.json(
      {
        error: {
          code: "media_in_use",
          message: "The media is in use.",
          details: { usages: [{ contentId: "c1" }] },
        },
      },
      { status: 409 },
    );
    const error = await apiErrorFrom(response);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: "media_in_use",
      message: "The media is in use.",
      details: { usages: [{ contentId: "c1" }] },
    });
  });

  it("details がなければ空のオブジェクトにする", async () => {
    const error = await apiErrorFrom(
      Response.json(
        { error: { code: "not_found", message: "Not found." } },
        { status: 404 },
      ),
    );
    expect(error.details).toEqual({});
  });

  it.each([
    ["JSON でない本文", new Response("404 Not Found", { status: 404 })],
    ["形の違う JSON", Response.json({ message: "oops" }, { status: 500 })],
    [
      "code が文字列でない",
      Response.json({ error: { code: 1, message: "x" } }, { status: 400 }),
    ],
    [
      "details がオブジェクトでない",
      Response.json(
        { error: { code: "x", message: "x", details: "x" } },
        { status: 400 },
      ),
    ],
  ])("%s のときは、code を持たずステータスだけを持つ", async (_, response) => {
    const error = await apiErrorFrom(response);
    expect(error.status).toBe(response.status);
    expect(error.code).toBeUndefined();
  });
});

describe("isUnauthenticated", () => {
  it("401 の ApiError だけを認証切れとみなす", () => {
    expect(isUnauthenticated(new ApiError(401, "unauthenticated", "x"))).toBe(
      true,
    );
    expect(isUnauthenticated(new ApiError(403, undefined, "x"))).toBe(false);
    expect(isUnauthenticated(new Error("401"))).toBe(false);
  });
});
