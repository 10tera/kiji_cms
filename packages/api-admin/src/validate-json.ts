import { sValidator } from "@hono/standard-validator";
import { errorResponse } from "./error-response";

type StandardSchema = Parameters<typeof sValidator>[1];

/**
 * リクエストの本文（JSON）を Valibot のスキーマで検証するミドルウェア（ADR 0001・0013）。合わなければ 400 の
 * `invalid_request` にし、`details.issues` に、どの項目（`path`）がなぜ（`message`）合わないかを入れる。
 * 検証を通った値は、ルートで `c.req.valid("json")` から受け取る
 */
export function validateJson<S extends StandardSchema>(schema: S) {
  // 下の middleware と戻り値の型（Promise）をそろえるために、async にしている
  const validate = sValidator("json", schema, async (result, c) =>
    result.success
      ? undefined
      : errorResponse(
          c,
          400,
          "invalid_request",
          "The request body is invalid.",
          {
            issues: result.error.map(({ path = [], message }) => ({
              path: path.map((segment) =>
                typeof segment === "object" ? segment.key : segment,
              ),
              message,
            })),
          },
        ),
  );

  const middleware: typeof validate = async (c, next) => {
    // JSON として読めない本文は、sValidator に任せると Hono がプレーンテキストの 400 にするので、先に読んで確かめる
    // （読んだ本文は Hono が持っているので、2 回読んでも問題ない）
    try {
      await c.req.json();
    } catch {
      return errorResponse(
        c,
        400,
        "invalid_request",
        "The request body is not valid JSON.",
      );
    }
    return validate(c, next);
  };
  return middleware;
}
