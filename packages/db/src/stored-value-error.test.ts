import { toErrorLog } from "@kiji/core";
import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { storedValueError } from "./stored-value-error";

const schema = v.array(
  v.object({ id: v.pipe(v.string(), v.regex(/^[a-z]+$/)), label: v.string() }),
);

function logOf(input: unknown) {
  const { issues = [] } = v.safeParse(schema, input);
  return JSON.stringify(toErrorLog(storedValueError("壊れています", issues)));
}

describe("storedValueError", () => {
  it("壊れている場所・規則・届いた値の型は残し、値は残さない", () => {
    const log = logOf([{ id: "秘密", label: 1 }]);

    expect(log).toContain("壊れています");
    expect(log).toContain("0.id: regex（string）, 0.label: string（number）");
    expect(log).not.toContain("秘密");
  });

  it("値がないことも分かる", () => {
    expect(logOf(undefined)).toContain("(全体): array（undefined）");
  });
});
