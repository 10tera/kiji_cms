import { afterEach, describe, expect, it } from "vitest";
import {
  createTestAdminApp,
  TEST_IDENTITY,
  TEST_NOW,
  type TestAdminApp,
} from "./testing";

describe("createTestAdminApp", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
  });

  async function open(...args: Parameters<typeof createTestAdminApp>) {
    opened = await createTestAdminApp(...args);
    return opened;
  }

  it("既定では TEST_IDENTITY として認証され、その人が編集者として登録されて後ろのルートに進む", async () => {
    const { app } = await open();
    app.get("/whoami", (c) => c.json(c.get("editor")));

    const res = await app.request("/api/whoami");

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      authId: TEST_IDENTITY.authId,
      email: TEST_IDENTITY.email,
      createdAt: TEST_NOW.toString(),
    });
  });

  it("アダプタを差し替えられる（認証できなければ 401）", async () => {
    const { app } = await open({ auth: { authenticate: async () => null } });

    const res = await app.request("/api/anything");

    expect(res.status).toBe(401);
  });

  it("時刻は TEST_NOW に止まり、ストレージはメモリ上に保存する", async () => {
    const { adapters } = await open();

    expect(adapters.clock.now().equals(TEST_NOW)).toBe(true);
    await adapters.storage.put("a.txt", new TextEncoder().encode("a").buffer, {
      contentType: "text/plain",
    });
    expect((await adapters.storage.get("a.txt"))?.size).toBe(1);
  });
});
