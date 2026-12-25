import { describe, expect, it } from "vitest";
import { isVersionConflictError } from "./version-conflict";

describe("isVersionConflictError", () => {
  it("メッセージに version_conflict があれば true", () => {
    expect(isVersionConflictError(new Error("version_conflict"))).toBe(true);
    expect(
      isVersionConflictError(
        new Error("D1_ERROR: version_conflict: SQLITE_CONSTRAINT"),
      ),
    ).toBe(true);
  });

  it("cause に包まれたエラーもたどる（Drizzle はドライバーのエラーを cause に包む）", () => {
    const driverError = new Error("SQLITE_CONSTRAINT: version_conflict");
    const wrapped = new Error("Failed query: update ...", {
      cause: new Error("batch failed", { cause: driverError }),
    });
    expect(isVersionConflictError(wrapped)).toBe(true);
  });

  it("ほかの制約のエラーや、名前の一部だけが同じ文字列は false", () => {
    expect(
      isVersionConflictError(
        new Error("UNIQUE constraint failed: collections.name"),
      ),
    ).toBe(false);
    expect(isVersionConflictError(new Error("version_conflicts"))).toBe(false);
    expect(isVersionConflictError(new Error("no_version_conflict"))).toBe(
      false,
    );
  });

  it("Error でない値は false", () => {
    expect(isVersionConflictError("version_conflict")).toBe(false);
    expect(isVersionConflictError(undefined)).toBe(false);
  });

  it("cause が循環していても止まる", () => {
    const a = new Error("a");
    const b = new Error("b", { cause: a });
    a.cause = b;
    expect(isVersionConflictError(a)).toBe(false);
  });
});
