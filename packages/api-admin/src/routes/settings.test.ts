import { testClient } from "hono/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestAdminApp, type TestAdminApp } from "../testing";

describe("GET /api/settings", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
    vi.restoreAllMocks();
  });

  it("設定を返す（既定は Asia/Tokyo と 10 MB）", async () => {
    opened = await createTestAdminApp();

    const res = await testClient(opened.app).api.settings.$get();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      timeZone: "Asia/Tokyo",
      maxMediaSize: 10_485_760,
    });
  });

  it("設定を読めなければ、既定値で補わずに 500 の internal_error にする", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    opened = await createTestAdminApp();
    vi.spyOn(
      opened.adapters.repositories.settings,
      "getTimeZone",
    ).mockRejectedValue(new Error("設定がないか、壊れています: timeZone"));

    const res = await testClient(opened.app).api.settings.$get();

    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({
      error: { code: "internal_error" },
    });
  });
});

describe("PATCH /api/settings", () => {
  let opened: TestAdminApp;

  beforeEach(async () => {
    opened = await createTestAdminApp();
  });

  afterEach(() => {
    opened.close();
    vi.restoreAllMocks();
  });

  const patch = (body: string) =>
    opened.app.request("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    });

  const read = async () =>
    (await testClient(opened.app).api.settings.$get()).json();

  it.each([
    ["1 MB", 1_048_576],
    ["50 MB", 52_428_800],
  ])(
    "上限を %s に変え、変えたあとの設定をすべて返す",
    async (_label, maxMediaSize) => {
      const res = await testClient(opened.app).api.settings.$patch({
        json: { maxMediaSize },
      });

      expect(res.status).toBe(200);
      const expected = { timeZone: "Asia/Tokyo", maxMediaSize };
      expect(await res.json()).toEqual(expected);
      expect(await read()).toEqual(expected);
    },
  );

  it.each([
    ["1 MB より小さい", '{"maxMediaSize":0}'],
    ["50 MB より大きい", '{"maxMediaSize":53477376}'],
    ["1 MB の倍数でない", '{"maxMediaSize":1048577}'],
    ["数でない", '{"maxMediaSize":"1048576"}'],
    ["知らない項目がある", '{"maxMediaSize":1048576,"x":1}'],
    ["まだ変えられない項目がある", '{"maxMediaSize":1048576,"timeZone":"UTC"}'],
    ["変える項目がない", "{}"],
    ["本文が空", ""],
  ])("%s なら 400 の invalid_request にし、変えない", async (_label, body) => {
    const res = await patch(body);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: "invalid_request" },
    });
    expect(await read()).toMatchObject({ maxMediaSize: 10_485_760 });
  });

  it("今の上限が壊れていて読めなくても、変えて直せる", async () => {
    vi.spyOn(
      opened.adapters.repositories.settings,
      "getMaxMediaSize",
    ).mockRejectedValue(new Error("x"));

    expect((await patch('{"maxMediaSize":1048576}')).status).toBe(200);
    vi.restoreAllMocks();

    expect(await read()).toMatchObject({ maxMediaSize: 1_048_576 });
  });

  it("ほかの設定を読めなければ、何も変えずに 500 にする", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { settings } = opened.adapters.repositories;
    vi.spyOn(settings, "getTimeZone").mockRejectedValue(new Error("x"));

    const res = await patch('{"maxMediaSize":1048576}');

    expect(res.status).toBe(500);
    expect(await settings.getMaxMediaSize()).toBe(10_485_760);
  });
});
