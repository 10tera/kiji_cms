import type { sValidator } from "@hono/standard-validator";

type StandardSchema = Parameters<typeof sValidator>[1];
type Issues = NonNullable<
  Extract<
    Awaited<ReturnType<StandardSchema["~standard"]["validate"]>>,
    { issues: readonly unknown[] }
  >["issues"]
>;

/** 検証のエラーを、応答の `details.issues` の形（どの項目（`path`）がなぜ（`message`）合わないか）に変える */
export function toIssues(issues: Issues) {
  return issues.map(({ path = [], message }) => ({
    path: path.map((segment) =>
      typeof segment === "object" ? segment.key : segment,
    ),
    message,
  }));
}
