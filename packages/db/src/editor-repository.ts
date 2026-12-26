import { type Editor, formatInstant, parseInstant } from "@kiji/core";
import type { EditorRepository } from "@kiji/core/admin";
import { eq } from "drizzle-orm";
import type { Database } from "./database";
import { editors } from "./schema";

/** 編集者のリポジトリの Drizzle による実装（ADR 0025） */
export function createEditorRepository({ db }: Database): EditorRepository {
  return {
    async findByAuthId(authId) {
      const row = await db
        .select()
        .from(editors)
        .where(eq(editors.authId, authId))
        .get();
      return row ? toEditor(row) : null;
    },

    async insertIfAbsent(editor) {
      // 1 つの文で「なければ入れる」を行い、対話的トランザクションを使わない（AGENTS.md の不変条件）。
      // 衝突を無視するのは auth_id の一意制約だけ。id（UUID v7）の衝突などはほかの不具合なので、例外のままにする
      await db
        .insert(editors)
        .values({
          id: editor.id,
          authId: editor.authId,
          email: editor.email,
          role: editor.role,
          createdAt: formatInstant(editor.createdAt),
        })
        .onConflictDoNothing({ target: editors.authId });
    },

    async updateEmail(id, email) {
      await db.update(editors).set({ email }).where(eq(editors.id, id));
    },
  };
}

function toEditor(row: typeof editors.$inferSelect): Editor {
  return {
    id: row.id,
    authId: row.authId,
    email: row.email,
    role: row.role,
    createdAt: parseInstant(row.createdAt),
  };
}
