// DB の制約のテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の schema-constraints.workerd.test.ts）
import { describeSchemaConstraints } from "./constraint-suite";
import { createTestDatabase } from "./testing";

describeSchemaConstraints("libSQL", createTestDatabase);
