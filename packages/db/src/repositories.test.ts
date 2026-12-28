// リポジトリのテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の repositories.workerd.test.ts）
import type { ContentData } from "@kiji/core";
import type { InStatement } from "@libsql/client";
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { createRepositories } from "./repositories";
import { describeRepositories } from "./repository-suite";
import { createTestDatabase } from "./testing";

async function open() {
  // 呼ぶたびに別の DB になり、マイグレーションで入る行（設定の既定値）のほかに行はない
  const opened = await createTestDatabase();
  return {
    ...opened,
    query: (statement: string) => opened.db.all(sql.raw(statement)),
  };
}

describeRepositories("libSQL", open);

// DB の行を直接書き換えるテスト。リポジトリを通さないと作れない状態なので、libSQL でだけ確かめる
describe("collections: DB の中身が壊れているとき（libSQL）", () => {
  it.each([
    [
      "知らない種類のフィールド",
      '[{"id":"a","label":"A","required":false,"type":"richText"}]',
    ],
    [
      "ID が重なるフィールド",
      '[{"id":"a","label":"A","required":false,"type":"date"},{"id":"a","label":"B","required":false,"type":"image"}]',
    ],
  ])(
    "%sを持つコレクションは、検証していない値を返さずに例外にする",
    async (_label, fields) => {
      const { db, repositories, close } = await open();
      try {
        await db.run(
          sql`INSERT INTO collections (id, name, label, kind, fields, version, created_at, updated_at) VALUES ('c1', 'broken', '壊れた', 'list', ${fields}, 1, '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
        );

        await expect(
          repositories.collections.findByName("broken"),
        ).rejects.toThrow(/フィールド定義が壊れています: broken/);
        await expect(repositories.collections.list()).rejects.toThrow(
          /フィールド定義が壊れています/,
        );
      } finally {
        close();
      }
    },
  );
});

describe("collections: 前の版で保存したフィールド定義（libSQL）", () => {
  it("任意の真偽値に残っている既定値を取り除いて返し、必須の既定値は残す（ADR 0027）", async () => {
    const { db, repositories, close } = await open();
    const fields = [
      { id: "a", label: "A", required: false, type: "boolean", default: true },
      { id: "b", label: "B", required: true, type: "boolean", default: false },
    ];
    try {
      await db.run(
        sql`INSERT INTO collections (id, name, label, kind, fields, version, created_at, updated_at) VALUES ('c1', 'old', '前の版', 'list', ${JSON.stringify(fields)}, 1, '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
      );

      const found = await repositories.collections.findByName("old");

      expect(found?.fields).toEqual([
        {
          id: "a",
          label: "A",
          required: false,
          description: "",
          type: "boolean",
        },
        { ...fields[1], description: "" },
      ]);
    } finally {
      close();
    }
  });
});

describe("collections: 消したフィールドの ID が壊れているとき（libSQL）", () => {
  it("文字列でない値があれば、検証していない値を返さずに例外にする", async () => {
    const { query, repositories, close } = await open();
    try {
      await query(
        `INSERT INTO collections (id, name, label, kind, fields, retired_field_ids, created_at, updated_at) VALUES ('c1', 'broken', '壊れた', 'list', '[]', '[1]', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
      );

      await expect(
        repositories.collections.findByName("broken"),
      ).rejects.toThrow(/消したフィールドの ID が壊れています: broken/);
    } finally {
      close();
    }
  });
});

describe("contents: DB の中身が壊れているとき（libSQL）", () => {
  it.each(["draft_data", "published_data"])(
    "%s に知らない形の値があれば、検証していない値を返さずに例外にする",
    async (column) => {
      const { query, repositories, close } = await open();
      try {
        const now = "2026-12-24T00:00:00.000Z";
        await query(
          `INSERT INTO editors (id, auth_id, email, role, created_at) VALUES ('e1', 'auth-1', 'a@example.com', 'admin', '${now}')`,
        );
        await query(
          `INSERT INTO collections (id, name, label, kind, fields, created_at, updated_at) VALUES ('c1', 'blogs', 'ブログ', 'list', '[]', '${now}', '${now}')`,
        );
        await query(
          `INSERT INTO contents (id, collection_id, slug, created_at, created_by) VALUES ('a1', 'c1', 'first', '${now}', 'e1')`,
        );
        await query(
          `INSERT INTO content_locales (content_id, locale, ${column}, updated_at, updated_by, published_at, revised_at) VALUES ('a1', 'ja', '{"title":["a"]}', '${now}', 'e1', '${now}', '${now}')`,
        );

        await expect(
          repositories.contents.findById("c1", "a1", "ja"),
        ).rejects.toThrow(/コンテンツの中身が壊れています: a1（ja）/);
      } finally {
        close();
      }
    },
  );
});

// 確かめてから書くまでの間に割り込む。割り込みはリポジトリの外からは起こせないので、読み取りの batch の直後に差し込む
describe("collections: スキーマの変更を確かめている間に、記事が公開されたとき（libSQL）", () => {
  const at = Temporal.Instant.from("2026-12-24T00:00:00Z");

  /** `before` を渡すと、先にそれを公開しておく。`times` は割り込む回数 */
  async function changeWhilePublishing(
    published: ContentData,
    before?: ContentData,
    times = 1,
  ) {
    const { db, repositories, close } = await open();
    try {
      await repositories.editors.insertIfAbsent({
        id: "e1",
        authId: "auth-1",
        email: "a@example.com",
        role: "admin",
        createdAt: at,
      });
      await repositories.collections.insert({
        id: "c1",
        name: "blogs",
        label: "ブログ",
        kind: "list",
        fields: [],
        retiredFieldIds: [],
        createdAt: at,
        updatedAt: at,
      });
      await repositories.contents.insert({
        id: "a1",
        collectionId: "c1",
        slug: "first",
        createdAt: at,
        createdBy: "e1",
        locale: "ja",
        draft: published,
      });
      const publish = (data: ContentData, readVersion: number) =>
        repositories.contents.publish(
          "a1",
          "ja",
          {
            draft: null,
            published: data,
            updatedAt: at,
            updatedBy: "e1",
            publishedAt: at,
            revisedAt: at,
          },
          readVersion,
          1,
        );
      if (before) await publish(before, 1);
      let reads = 0;
      const interrupted = createRepositories({
        db,
        batch: async (queries) => {
          const result = await db.batch(queries);
          if (++reads <= times) {
            await publish(published, before ? reads + 1 : reads);
          }
          return result;
        },
      });
      const result = await interrupted.collections.update(
        "c1",
        {
          name: "blogs",
          label: "変えた",
          fields: [],
          retiredFieldIds: [],
          deletesFields: false,
          check: {
            conditions: [{ fieldId: "title", maxLength: 3 }],
            titleFieldId: "title",
          },
          updatedAt: at,
        },
        1,
      );
      return {
        result,
        reads,
        saved: await repositories.collections.findByName("blogs"),
      };
    } finally {
      close();
    }
  }

  it("合わない記事なら、確かめ直して断る", async () => {
    const { result, saved } = await changeWhilePublishing({
      title: "長い題名",
    });

    expect(result).toMatchObject({
      error: {
        code: "schema_change_rejected",
        details: { contents: [{ id: "a1", title: "長い題名" }] },
      },
    });
    expect(saved).toMatchObject({ label: "ブログ", version: 1 });
  });

  it("SQL だけでは決められず、確かめ直すと合う記事なら、そのまま変える", async () => {
    const { result, reads, saved } = await changeWhilePublishing({
      title: "😀a",
    });

    expect(result).toMatchObject({ ok: true });
    expect(reads).toBe(2);
    expect(saved).toMatchObject({ label: "変えた", version: 2 });
  });

  it("確かめるたびに記事が公開され続けたら、5 回で version_conflict を返し、何も変えない", async () => {
    const { result, reads, saved } = await changeWhilePublishing(
      { title: "😀a" },
      undefined,
      Number.POSITIVE_INFINITY,
    );

    expect(result).toEqual({ ok: false, error: { code: "version_conflict" } });
    expect(reads).toBe(5);
    expect(saved).toMatchObject({ label: "ブログ", version: 1 });
  });

  it("合わなかった記事が、一覧を作っている間に合う中身になったら、確かめ直して変える", async () => {
    const { result, reads, saved } = await changeWhilePublishing(
      { title: "短い" },
      { title: "長い題名" },
    );

    expect(result).toMatchObject({ ok: true });
    expect(reads).toBe(2);
    expect(saved).toMatchObject({ label: "変えた", version: 2 });
  });
});

describe("collections: スキーマの変更で確かめる記事が大きいとき（libSQL）", () => {
  const now = "2026-12-24T00:00:00.000Z";
  // 1 件 900 KB の上限に近い記事が、合わせて D1 の結果の上限（50 MB）を超える件数
  const COUNT = 60;
  const LENGTH = 890_000;

  async function changeMaxLength(maxLength: number) {
    const { db, query, repositories, close } = await open();
    try {
      await query(
        `INSERT INTO editors (id, auth_id, email, role, created_at) VALUES ('e1', 'auth-1', 'a@example.com', 'admin', '${now}')`,
      );
      await query(
        `INSERT INTO collections (id, name, label, kind, fields, created_at, updated_at) VALUES ('c1', 'blogs', 'ブログ', 'list', '[]', '${now}', '${now}')`,
      );
      const numbers = `WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < ${COUNT})`;
      await query(
        `${numbers} INSERT INTO contents (id, collection_id, slug, created_at, created_by) SELECT 'a' || n, 'c1', 'post-' || n, '${now}', 'e1' FROM numbers`,
      );
      await query(
        `${numbers} INSERT INTO content_locales (content_id, locale, published_data, updated_at, updated_by, published_at, revised_at) SELECT 'a' || n, 'ja', json_object('title', '題名', 'body', '😀' || printf('%.*c', ${LENGTH}, 'a')), '${now}', 'e1', '${now}', '${now}' FROM numbers`,
      );
      const sizes: number[] = [];
      const record = (rows: unknown) =>
        sizes.push(Buffer.byteLength(JSON.stringify(rows)));
      const { $client: client } = db;
      const execute = client.execute.bind(client);
      vi.spyOn(client, "execute").mockImplementation(
        async (statement: InStatement) => {
          const result = await execute(statement);
          record(result.rows);
          return result;
        },
      );
      const batch = client.batch.bind(client);
      vi.spyOn(client, "batch").mockImplementation(async (...args) => {
        const results = await batch(...args);
        record(results.map(({ rows }) => rows));
        return results;
      });
      const result = await repositories.collections.update(
        "c1",
        {
          name: "blogs",
          label: "変えた",
          fields: [],
          retiredFieldIds: [],
          deletesFields: false,
          check: {
            conditions: [{ fieldId: "body", maxLength }],
            titleFieldId: "title",
          },
          updatedAt: Temporal.Instant.from(now),
        },
        1,
      );
      return { result, largest: Math.max(...sizes) };
    } finally {
      close();
    }
  }

  it.each([
    ["SQL だけでは決められず、合わない", LENGTH + 1],
    ["SQL だけで合わないと分かる", 10],
  ])("%s記事は、本文を分けて読んで断る", async (_label, maxLength) => {
    const { result, largest } = await changeMaxLength(maxLength);

    expect(result).toMatchObject({
      error: {
        code: "schema_change_rejected",
        details: { contentCount: COUNT },
      },
    });
    if (result.ok || result.error.code !== "schema_change_rejected") {
      throw new Error("断られていない");
    }
    expect(result.error.details).toHaveProperty("contents.length", COUNT);
    expect(largest).toBeLessThan(25_000_000);
  });

  it("すべて合う記事なら、本文を分けて読んで変える", async () => {
    const { result, largest } = await changeMaxLength(LENGTH + 2);

    expect(result).toMatchObject({ ok: true });
    expect(largest).toBeLessThan(25_000_000);
  });
});

describe("版の競合で弾かれた直後に、対象が消されたとき（libSQL）", () => {
  const at = Temporal.Instant.from("2026-12-24T00:00:00Z");
  const now = "2026-12-24T00:00:00.000Z";

  /** 版 2 のコレクションと記事を作り、書き込みが弾かれたら `deletion` を実行するリポジトリを返す */
  async function openWithDeletion(deletion: string) {
    const { db, query, close } = await open();
    await query(
      `INSERT INTO editors (id, auth_id, email, role, created_at) VALUES ('e1', 'auth-1', 'a@example.com', 'admin', '${now}')`,
    );
    await query(
      `INSERT INTO collections (id, name, label, kind, fields, version, created_at, updated_at) VALUES ('c1', 'blogs', 'ブログ', 'list', '[]', 2, '${now}', '${now}')`,
    );
    await query(
      `INSERT INTO contents (id, collection_id, slug, created_at, created_by) VALUES ('a1', 'c1', 'first', '${now}', 'e1')`,
    );
    await query(
      `INSERT INTO content_locales (content_id, locale, draft_data, version, updated_at, updated_by) VALUES ('a1', 'ja', '{}', 2, '${now}', 'e1')`,
    );
    const repositories = createRepositories({
      db,
      batch: async (queries) => {
        try {
          return await db.batch(queries);
        } catch (error) {
          await query(deletion);
          throw error;
        }
      },
    });
    return { repositories, close };
  }

  it("スキーマの変更は not_found を返す", async () => {
    const { repositories, close } = await openWithDeletion(
      "DELETE FROM collections WHERE id = 'c1'",
    );
    try {
      const result = await repositories.collections.update(
        "c1",
        {
          name: "blogs",
          label: "変えた",
          fields: [],
          retiredFieldIds: [],
          // 書き込みも batch になり、弾かれた直後に割り込める
          deletesFields: true,
          check: {
            conditions: [{ fieldId: "title", required: true }],
            titleFieldId: null,
          },
          updatedAt: at,
        },
        1,
      );

      expect(result).toEqual({ ok: false, error: { code: "not_found" } });
    } finally {
      close();
    }
  });

  it("公開は not_found を返す", async () => {
    const { repositories, close } = await openWithDeletion(
      "DELETE FROM contents WHERE id = 'a1'",
    );
    try {
      const result = await repositories.contents.publish(
        "a1",
        "ja",
        {
          draft: null,
          published: {},
          updatedAt: at,
          updatedBy: "e1",
          publishedAt: at,
          revisedAt: at,
        },
        1,
        2,
      );

      expect(result).toEqual({ ok: false, error: { code: "not_found" } });
    } finally {
      close();
    }
  });
});
