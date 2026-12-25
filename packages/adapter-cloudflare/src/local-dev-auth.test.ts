import type { Auth } from "@kiji/core";
import { describe, expect, it } from "vitest";
import { isLocalDevAuthEnabled, withLocalDevAuth } from "./local-dev-auth";

const requestTo = (url: string) => new Request(url);

describe("isLocalDevAuthEnabled", () => {
  it.each([
    "http://localhost:8787/api/contents",
    "http://127.0.0.1:8787/api/contents",
    "http://localhost/api/contents",
  ])("KIJI_DEV_AUTH=1 でローカルのホスト名（%s）なら使ってよい", (url) => {
    expect(isLocalDevAuthEnabled(requestTo(url), "1")).toBe(true);
  });

  it.each([undefined, "", "0", "true", "yes", " 1"])(
    "KIJI_DEV_AUTH が 1 でない（%j）なら、ローカルでも使わない",
    (flag) => {
      expect(
        isLocalDevAuthEnabled(requestTo("http://localhost:8787/api"), flag),
      ).toBe(false);
    },
  );

  it.each([
    "https://admin.example.com/api/contents",
    "https://localhost.example.com/api/contents",
    "https://kiji.example.workers.dev/api/contents",
    "http://192.168.0.10:8787/api/contents",
  ])(
    "KIJI_DEV_AUTH=1 でも、ローカル以外のホスト名（%s）なら使わない",
    (url) => {
      expect(isLocalDevAuthEnabled(requestTo(url), "1")).toBe(false);
    },
  );
});

// 本番の Auth の代わり。呼ばれた回数を数え、常に認証できない（null）を返す
function createRejectingAuth() {
  const calls: string[] = [];
  const auth: Auth = {
    authenticate: async (request) => {
      calls.push(request.url);
      return null;
    },
  };
  return { auth, calls };
}

describe("withLocalDevAuth", () => {
  it("ローカル開発の条件を満たせば、本番の Auth を呼ばずに決まった編集者を返す", async () => {
    const { auth, calls } = createRejectingAuth();
    const editor = await withLocalDevAuth(auth, "1").authenticate(
      requestTo("http://localhost:8787/api"),
    );
    expect(editor).toEqual({ authId: "local-dev", email: "dev@localhost" });
    expect(calls).toEqual([]);
  });

  it("KIJI_DEV_AUTH=1 でも本番のホスト名なら本番の Auth に任せる（素通りしない）", async () => {
    const { auth, calls } = createRejectingAuth();
    const editor = await withLocalDevAuth(auth, "1").authenticate(
      requestTo("https://admin.example.com/api"),
    );
    expect(editor).toBeNull();
    expect(calls).toEqual(["https://admin.example.com/api"]);
  });

  it("KIJI_DEV_AUTH がなければ、ローカルでも本番の Auth に任せる", async () => {
    const { auth, calls } = createRejectingAuth();
    const editor = await withLocalDevAuth(auth, undefined).authenticate(
      requestTo("http://localhost:8787/api"),
    );
    expect(editor).toBeNull();
    expect(calls).toHaveLength(1);
  });
});
