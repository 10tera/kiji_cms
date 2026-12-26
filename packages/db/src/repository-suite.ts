// リポジトリのテストの中身（ADR 0019・0025）。D1（workerd）と libSQL（Node）の両方で同じテストを流すために、
// リポジトリの束を開く関数を受け取る形にしてある（DB の制約のテストの constraint-suite.ts と同じ考え方）。呼ぶ側は次の 2 つ。
// - libSQL: packages/db/src/repositories.test.ts
// - D1: packages/adapter-cloudflare/src/repositories.workerd.test.ts
import type { Collection, Editor, Field } from "@kiji/core";
import type { Repositories } from "@kiji/core/admin";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rejection } from "./constraint-suite";

/** 開いたリポジトリの束。`close` は、使い終わったら閉じる必要がある DB（libSQL）だけが持つ */
export interface OpenedTestRepositories {
  repositories: Repositories;
  close?: () => void;
}

const T1 = Temporal.Instant.from("2026-12-24T00:00:00Z");

const T2 = Temporal.Instant.from("2026-12-25T00:00:00Z");

const titleField: Field = {
  id: "title",
  label: "タイトル",
  required: true,
  description: "",
  type: "text",
  maxLength: 100,
};

function collection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    fields: [titleField],
    version: 1,
    createdAt: T1,
    updatedAt: T1,
    ...overrides,
  };
}

/** 2 つ目のコレクション（名前・形式・作った日時が違う） */
function otherCollection(): Collection {
  return collection({
    id: "0194a000-0000-7000-8000-0000000000c2",
    name: "news",
    label: "お知らせ",
    kind: "object",
    fields: [],
    createdAt: T2,
    updatedAt: T2,
  });
}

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

    describe("collections", () => {
      it("作ったコレクションを名前で引ける（フィールド定義と日時も戻る）", async () => {
        const { collections } = opened.repositories;
        expect(await collections.insert(collection())).toEqual({
          ok: true,
          value: undefined,
        });

        const found = await collections.findByName("blogs");

        expect(found).toEqual(collection());
        expect(found?.createdAt.equals(T1)).toBe(true);
      });

      it("いない名前なら null を返す", async () => {
        expect(
          await opened.repositories.collections.findByName("nothing"),
        ).toBeNull();
      });

      it("一覧は作った順に返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(otherCollection());
        await collections.insert(collection());

        const listed = await collections.list();

        expect(listed.map((item) => item.name)).toEqual(["blogs", "news"]);
      });

      it("同じ名前のコレクションは作れず、name_taken を返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());

        const result = await collections.insert(
          collection({ id: "0194a000-0000-7000-8000-0000000000c9" }),
        );

        expect(result).toEqual({ ok: false, error: { code: "name_taken" } });
        expect(await collections.list()).toHaveLength(1);
      });

      it("名前・表示名・フィールド定義を変え、版を 1 つ進めて、変えたあとのコレクションを返す（形式と作った日時は変わらない）", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        const changes = {
          name: "posts",
          label: "記事",
          fields: [
            titleField,
            { ...titleField, id: "body", type: "textarea" as const },
          ],
          updatedAt: T2,
        };

        const result = await collections.update(collection().id, changes, 1);

        const expected = collection({ ...changes, version: 2 });
        expect(result).toEqual({ ok: true, value: expected });
        expect(await collections.findByName("posts")).toEqual(expected);
        expect(await collections.findByName("blogs")).toBeNull();
      });

      it("読んだあとでほかの人が先に更新していれば version_conflict を返し、何も変えない", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        const changes = {
          name: "blogs",
          label: "1 人目",
          fields: [],
          updatedAt: T2,
        };
        await collections.update(collection().id, changes, 1);

        const result = await collections.update(
          collection().id,
          { ...changes, label: "2 人目" },
          1,
        );

        expect(result).toEqual({
          ok: false,
          error: { code: "version_conflict" },
        });
        expect(await collections.findByName("blogs")).toMatchObject({
          label: "1 人目",
          version: 2,
        });
      });

      it("ほかのコレクションと同じ名前には変えられず、name_taken を返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        await collections.insert(otherCollection());

        const result = await collections.update(
          collection().id,
          { name: "news", label: "ブログ", fields: [], updatedAt: T2 },
          1,
        );

        expect(result).toEqual({ ok: false, error: { code: "name_taken" } });
        expect(await collections.findByName("blogs")).toEqual(collection());
      });

      it("読んだあとで消されていれば not_found を返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        await collections.delete(collection().id);

        const result = await collections.update(
          collection().id,
          { name: "blogs", label: "ブログ", fields: [], updatedAt: T2 },
          1,
        );

        expect(result).toEqual({ ok: false, error: { code: "not_found" } });
      });

      it("消したコレクションは引けなくなり、ほかのコレクションは残る。ないものを消しても失敗しない", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        await collections.insert(otherCollection());

        await collections.delete(collection().id);
        await collections.delete(collection().id);

        expect(await collections.findByName("blogs")).toBeNull();
        expect(await collections.findByName("news")).toEqual(otherCollection());
      });
    });
  });
}
