// DB の制約のテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の schema-constraints.workerd.test.ts）
import { readdirSync, readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import {
  describeMediaUsageFieldMigration,
  describeSchemaConstraints,
  TABLES_IN_DELETE_ORDER,
} from "./constraint-suite";
import { createTestDatabase } from "./testing";

async function open() {
  const opened = await createTestDatabase();
  // マイグレーションで入る行（設定の既定値）を消し、行のない DB から始める（describeSchemaConstraints の約束）
  for (const table of TABLES_IN_DELETE_ORDER) {
    await opened.db.run(sql.raw(`DELETE FROM ${table}`));
  }
  return opened;
}

describeSchemaConstraints("libSQL", open);

const migrations = new URL("../migrations/", import.meta.url);

describeMediaUsageFieldMigration("libSQL", open, (prefix) => {
  const file = readdirSync(migrations).find((name) => name.startsWith(prefix));
  if (!file) throw new Error(`${prefix} のマイグレーションがない`);
  return readFileSync(new URL(file, migrations), "utf8").split(
    "--> statement-breakpoint",
  );
});
