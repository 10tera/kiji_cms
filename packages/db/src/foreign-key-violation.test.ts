import { describe, expect, it } from "vitest";
import { isForeignKeyViolation } from "./foreign-key-violation";

const MESSAGE = "D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT";

describe("isForeignKeyViolation", () => {
  it("外部キーの制約の違反なら、cause に包まれていても true", () => {
    expect(isForeignKeyViolation(new Error(MESSAGE))).toBe(true);
    expect(
      isForeignKeyViolation(
        new Error("Failed query", { cause: new Error(MESSAGE) }),
      ),
    ).toBe(true);
  });

  it("ほかの制約の違反や、Error でない値は false", () => {
    expect(
      isForeignKeyViolation(
        new Error("UNIQUE constraint failed: contents.collection_id"),
      ),
    ).toBe(false);
    expect(isForeignKeyViolation(MESSAGE)).toBe(false);
  });

  it("cause が循環していても止まる", () => {
    const a = new Error("a");
    a.cause = new Error("b", { cause: a });
    expect(isForeignKeyViolation(a)).toBe(false);
  });
});
