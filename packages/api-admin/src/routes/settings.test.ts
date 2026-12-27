import { testClient } from "hono/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestAdminApp, type TestAdminApp } from "../testing";

describe("GET /api/settings", () => {
  let opened: TestAdminApp | undefined;

  afterEach(() => {
    opened?.close();
    opened = undefined;
    vi.restoreAllMocks();
  });

  it("CMS のタイムゾーンを返す（既定は Asia/Tokyo）", async () => {
    opened = await createTestAdminApp();

    const res = await testClient(opened.app).api.settings.$get();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ timeZone: "Asia/Tokyo" });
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
