import { describe, expect, it } from "vitest";
import { actions, can, type EditorRole } from "./permissions";

describe("can", () => {
  it.each(actions)("admin は %s をしてよい", (action) => {
    expect(can({ role: "admin" }, action)).toBe(true);
  });

  // editor・viewer の中身は Phase 3 で決める。それまでは何も許さないことを固定し、
  // 決めないまま権限を与える変更をテストで止める
  it.each(actions)(
    "editor は（Phase 3 で決めるまで）%s をしてはいけない",
    (action) => {
      expect(can({ role: "editor" }, action)).toBe(false);
    },
  );

  it.each(actions)(
    "viewer は（Phase 3 で決めるまで）%s をしてはいけない",
    (action) => {
      expect(can({ role: "viewer" }, action)).toBe(false);
    },
  );

  it("知らない役割には何も許さない", () => {
    // 型の上ではありえない値を、DB などから型の検証をすり抜けて届いた場合を想定して渡す。
    // わざと不正な値を作るためのアサーションなので、この行だけ lint を止める
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const unknownRole = "owner" as EditorRole;
    for (const action of actions) {
      expect(can({ role: unknownRole }, action)).toBe(false);
    }
  });

  it("操作の一覧に重複がない", () => {
    expect(new Set(actions).size).toBe(actions.length);
  });
});
