// リポジトリのテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の repositories.workerd.test.ts）
import { createRepositories } from "./repositories";
import { describeRepositories } from "./repository-suite";
import { createTestDatabase } from "./testing";

describeRepositories("libSQL", async () => {
  // 呼ぶたびに別の DB になり、マイグレーションで入る行（設定の既定値）のほかに行はない
  const { db, close } = await createTestDatabase();
  return {
    repositories: createRepositories({
      db,
      batch: (queries) => db.batch(queries),
    }),
    close,
  };
});
