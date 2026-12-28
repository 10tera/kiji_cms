import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/lib/api-error";
import { rejectedConflicts } from "./rejection";

const details = {
  contents: [
    {
      id: "a1",
      slug: null,
      locale: "ja",
      status: "published",
      title: null,
      problems: [{ fieldId: "category", reason: "required" }],
    },
  ],
  contentCount: 1,
};

describe("rejectedConflicts", () => {
  it("断られたときの記事の一覧を読む", () => {
    expect(
      rejectedConflicts(
        new ApiError(422, "schema_change_rejected", "x", details),
      ),
    ).toEqual(details);
  });

  it.each([
    ["ほかのエラー", new ApiError(409, "version_conflict", "x", details)],
    ["API のものでない失敗", new Error("x")],
    [
      "知らない理由のある応答",
      new ApiError(422, "schema_change_rejected", "x", {
        ...details,
        contents: [
          {
            ...details.contents[0],
            problems: [{ fieldId: "category", reason: "unknown" }],
          },
        ],
      }),
    ],
    ["補足のない応答", new ApiError(422, "schema_change_rejected", "x")],
  ])("%sなら undefined を返す", (_label, error) => {
    expect(rejectedConflicts(error)).toBeUndefined();
  });
});
