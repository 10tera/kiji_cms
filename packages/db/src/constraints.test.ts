// DB の制約のテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の schema-constraints.workerd.test.ts）
import { sql } from "drizzle-orm";
import {
  describeSchemaConstraints,
  TABLES_IN_DELETE_ORDER,
} from "./constraint-suite";
import { createTestDatabase } from "./testing";

describeSchemaConstraints("libSQL", async () => {
  const opened = await createTestDatabase();
  // マイグレーションで入る行（設定の既定値）を消し、行のない DB から始める（describeSchemaConstraints の約束）
  for (const table of TABLES_IN_DELETE_ORDER) {
    await opened.db.run(sql.raw(`DELETE FROM ${table}`));
  }
  return opened;
});
