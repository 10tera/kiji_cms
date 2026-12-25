import { describe, expect, it } from "vitest";
import type { Adapters, PublicAdapters } from "./index";

// 型のテスト。@ts-expect-error の行で型エラーが起きなくなると typecheck が失敗する。
// 管理用のリポジトリの束に書き込みのメソッドがあるので、公開用の束では足りない（ADR 0013）
const toAdmin = (adapters: PublicAdapters): Adapters =>
  // @ts-expect-error 公開用の束には管理用のリポジトリ（editors など）がない
  adapters;

describe("Adapters と PublicAdapters", () => {
  it("公開用のアダプタ（読み取りだけのリポジトリ）は、管理用のアダプタとして渡せない", () => {
    expect(typeof toAdmin).toBe("function");
  });
});
