import { sValidator } from "@hono/standard-validator";
import { errorResponse } from "./error-response";
import { toIssues } from "./validation-issues";

type StandardSchema = Parameters<typeof sValidator>[1];

/**
 * クエリ（`?page=2` など）を Valibot のスキーマで検証するミドルウェア。合わなければ、本文の検証（validate-json.ts）と
 * 同じ形の 400 の `invalid_request` にする。検証を通った値は `c.req.valid("query")` から受け取る
 */
export function validateQuery<S extends StandardSchema>(schema: S) {
  return sValidator("query", schema, (result, c) =>
    result.success
      ? undefined
      : errorResponse(c, 400, "invalid_request", "The query is invalid.", {
          issues: toIssues(result.error),
        }),
  );
}
