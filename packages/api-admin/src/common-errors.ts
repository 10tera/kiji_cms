import type { ErrorMapping } from "./error-response";

/**
 * 権限がないときの応答（ADR 0020）。どのサービスも最初に `can()` を呼んで `forbidden` を返しうるので、
 * ルートごとの表（`ErrorMapping`）にこれを展開して使う
 */
export const forbiddenError: ErrorMapping<"forbidden"> = {
  forbidden: {
    status: 403,
    message: "You do not have permission to perform this action.",
  },
};
