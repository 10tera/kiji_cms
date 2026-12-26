import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./unique-violation";

describe("isUniqueViolation", () => {
  it("cause をたどって、指定した列の一意制約の違反を見つける", () => {
    const error = new Error("Failed query: insert into collections ...", {
      cause: new Error(
        "D1_ERROR: UNIQUE constraint failed: collections.name: SQLITE_CONSTRAINT",
      ),
    });
    expect(isUniqueViolation(error, "collections.name")).toBe(true);
  });

  it("ほかの列の違反は見分けない（名前の先頭が同じ列も）", () => {
    const error = new Error("UNIQUE constraint failed: collections.name_kana");
    expect(isUniqueViolation(error, "collections.name")).toBe(false);
    expect(
      isUniqueViolation(
        new Error("UNIQUE constraint failed: collections.id"),
        "collections.name",
      ),
    ).toBe(false);
  });

  it("複数の列の制約の違反は、先頭の列の違反として見分けない", () => {
    const error = new Error(
      "UNIQUE constraint failed: collections.name, collections.kind",
    );
    expect(isUniqueViolation(error, "collections.name")).toBe(false);
  });

  it("libSQL の形（メッセージの終わりに列名がある）も見分ける", () => {
    const error = new Error(
      "SQLITE_CONSTRAINT_UNIQUE: UNIQUE constraint failed: collections.name",
    );
    expect(isUniqueViolation(error, "collections.name")).toBe(true);
  });

  it("一意制約でないエラーや、Error でない値は false", () => {
    expect(
      isUniqueViolation(
        new Error("CHECK constraint failed: collections_kind_check"),
        "collections.name",
      ),
    ).toBe(false);
    expect(
      isUniqueViolation(
        "UNIQUE constraint failed: collections.name",
        "collections.name",
      ),
    ).toBe(false);
  });

  it("cause が循環していても止まる", () => {
    const error = new Error("outer");
    Object.assign(error, { cause: error });
    expect(isUniqueViolation(error, "collections.name")).toBe(false);
  });
});
