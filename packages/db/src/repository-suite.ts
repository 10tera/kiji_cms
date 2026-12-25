// リポジトリのテストの中身（ADR 0019・0025）。D1（workerd）と libSQL（Node）の両方で同じテストを流すために、
// リポジトリの束を開く関数を受け取る形にしてある（DB の制約のテストの constraint-suite.ts と同じ考え方）。呼ぶ側は次の 2 つ。
// - libSQL: packages/db/src/repositories.test.ts
// - D1: packages/adapter-cloudflare/src/repositories.workerd.test.ts
import type { Editor } from "@kiji/core";
import type { Repositories } from "@kiji/core/admin";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rejection } from "./constraint-suite";

/** 開いたリポジトリの束。`close` は、使い終わったら閉じる必要がある DB（libSQL）だけが持つ */
export interface OpenedTestRepositories {
  repositories: Repositories;
  close?: () => void;
}

const T1 = Temporal.Instant.from("2026-12-24T00:00:00Z");

function editor(overrides: Partial<Editor> = {}): Editor {
  return {
    id: "0194a000-0000-7000-8000-000000000001",
    authId: "auth-1",
    email: "a@example.com",
    role: "admin",
    createdAt: T1,
    ...overrides,
  };
}

/**
 * リポジトリのテストを定義する。`open` は、編集者などの行がない DB のリポジトリの束を返す
 */
export function describeRepositories(
  name: string,
  open: () => Promise<OpenedTestRepositories>,
): void {
  describe(`リポジトリ（${name}）`, () => {
    let opened: OpenedTestRepositories;

    beforeEach(async () => {
      opened = await open();
    });

    afterEach(() => {
      opened.close?.();
    });

    describe("editors", () => {
      it("登録した編集者を authId で引ける（日時は Temporal で戻る）", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());

        const found = await editors.findByAuthId("auth-1");

        expect(found).toEqual(editor());
        expect(found?.createdAt.equals(T1)).toBe(true);
      });

      it("いない authId なら null を返す", async () => {
        expect(
          await opened.repositories.editors.findByAuthId("nobody"),
        ).toBeNull();
      });

      it("同じ authId の編集者がいれば、登録しても何もしない（先にいた編集者が残る）", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());

        await editors.insertIfAbsent(
          editor({
            id: "0194a000-0000-7000-8000-000000000002",
            email: "b@example.com",
          }),
        );

        expect(await editors.findByAuthId("auth-1")).toEqual(editor());
      });

      // メモリ上の libSQL も Miniflare の D1 も文を 1 つずつ流すので、本当の同時実行は再現できない。
      // ここでは、2 つ目の登録が ON CONFLICT で無視され、どちらの順でも編集者が 1 人になることを確かめる
      it("同じ authId の登録が同時に来ても、編集者は 1 人になる", async () => {
        const { editors } = opened.repositories;

        await Promise.all([
          editors.insertIfAbsent(editor()),
          editors.insertIfAbsent(
            editor({ id: "0194a000-0000-7000-8000-000000000002" }),
          ),
        ]);

        const found = await editors.findByAuthId("auth-1");
        expect([
          "0194a000-0000-7000-8000-000000000001",
          "0194a000-0000-7000-8000-000000000002",
        ]).toContain(found?.id);
      });

      it("id が衝突したときは無視せずに失敗する（authId の衝突だけを無視する）", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());

        expect(
          await rejection(editors.insertIfAbsent(editor({ authId: "auth-2" }))),
        ).toMatch(/UNIQUE constraint failed: editors\.id/);
      });

      it("メールアドレスを変えられる。ほかの編集者は変わらない", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());
        const other = editor({
          id: "0194a000-0000-7000-8000-000000000002",
          authId: "auth-2",
          email: "other@example.com",
        });
        await editors.insertIfAbsent(other);

        await editors.updateEmail(editor().id, "new@example.com");

        expect(await editors.findByAuthId("auth-1")).toEqual(
          editor({ email: "new@example.com" }),
        );
        expect(await editors.findByAuthId("auth-2")).toEqual(other);
      });
    });
  });
}
