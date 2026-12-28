import type { Editor } from "@kiji/core";
import type { Repositories } from "@kiji/core/admin";
import { describe, expect, it, vi } from "vitest";
import type { Env } from "./adapters";
import worker from "./index";

// Worker の配線（アダプタの組み立てと、認証の判定の通し方）を Node 上で確かめる。
// D1・R2 はこのテストでは呼ばれないので、中身のない偽物を渡す。認証を通ると管理 API が編集者を引く（ADR 0025）ので、
// D1 のリポジトリの束だけはメモリ上の偽物に差し替える（D1 の実物での確認は index.workerd.test.ts で行う）。
// workerd 上での確認（wrangler.jsonc の設定のままローカル用の Auth が効くか）は index.workerd.test.ts で行う
// vi.mock はファイルの先頭に持ち上げられるので、モックの中で使う値は vi.hoisted で一緒に持ち上げる
const { notCalled } = vi.hoisted(() => ({
  notCalled: () => {
    throw new Error("このテストでは使わない");
  },
}));

vi.mock(import("@kiji/adapter-cloudflare"), async (importOriginal) => ({
  ...(await importOriginal()),
  createD1Repositories: (): Repositories => {
    const editors = new Map<string, Editor>();
    return {
      editors: {
        findByAuthId: async (authId) => editors.get(authId) ?? null,
        insertIfAbsent: async (editor) => {
          if (!editors.has(editor.authId)) {
            editors.set(editor.authId, editor);
          }
        },
        updateEmail: async () => {},
      },
      // 認証の配線のテストでは呼ばれない
      apiKeys: { list: notCalled, insert: notCalled, revoke: notCalled },
      collections: {
        list: notCalled,
        findByName: notCalled,
        insert: notCalled,
        update: notCalled,
        delete: notCalled,
      },
      contents: {
        list: notCalled,
        findById: notCalled,
        insert: notCalled,
        update: notCalled,
        publish: notCalled,
        updateSlug: notCalled,
        delete: notCalled,
      },
      media: {
        list: notCalled,
        findById: notCalled,
        listUsages: notCalled,
        insert: notCalled,
        delete: notCalled,
      },
      settings: {
        getDefaultLocale: notCalled,
        getTimeZone: notCalled,
        getMaxMediaSize: notCalled,
        setMaxMediaSize: notCalled,
      },
    };
  },
}));
function createEnv(overrides: Partial<Env> = {}): Env {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テストで呼ばれないバインディングの偽物
  const unused = {} as unknown as D1Database & R2Bucket;
  return {
    DB: unused,
    MEDIA: unused,
    ACCESS_TEAM_DOMAIN: "https://example.cloudflareaccess.com",
    ACCESS_AUD: "aud-tag",
    ...overrides,
  };
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- このテストでは waitUntil などを使わない
const ctx = {} as ExecutionContext;

async function fetchWorker(url: string, env: Env) {
  // workers-types の Request と Web 標準の Request は型が少し違うので、Worker が受け取る型に合わせる
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 実行時は同じ Request
  const request = new Request(url) as Parameters<typeof worker.fetch>[0];
  return worker.fetch(request, env, ctx);
}

describe("admin-worker", () => {
  it("Access の JWT がなければ管理 API は 401 を返す", async () => {
    const response = await fetchWorker(
      "https://admin.example.com/api/contents",
      createEnv(),
    );
    expect(response.status).toBe(401);
  });

  it("ローカル開発（KIJI_DEV_AUTH=1 かつ localhost）なら認証を通る", async () => {
    const response = await fetchWorker(
      "http://localhost:8787/api/contents",
      createEnv({ KIJI_DEV_AUTH: "1" }),
    );
    // 認証は通り、まだエンドポイントがないので 404 になる
    expect(response.status).toBe(404);
  });

  it("KIJI_DEV_AUTH=1 が本番に紛れ込んでも、本番のホスト名では 401 のまま", async () => {
    const response = await fetchWorker(
      "https://admin.example.com/api/contents",
      createEnv({ KIJI_DEV_AUTH: "1" }),
    );
    expect(response.status).toBe(401);
  });
  it.each([undefined, "0"])(
    "localhost でも KIJI_DEV_AUTH が 1 でない（%j）なら 401 を返す",
    async (flag) => {
      const response = await fetchWorker(
        "http://localhost:8787/api/contents",
        createEnv({ KIJI_DEV_AUTH: flag }),
      );
      expect(response.status).toBe(401);
    },
  );
});
