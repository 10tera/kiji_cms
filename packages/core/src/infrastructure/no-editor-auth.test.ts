import { describe, expect, it } from "vitest";
import { noEditorAuth } from "./no-editor-auth";

describe("noEditorAuth", () => {
  it("どんなリクエストでも null を返す", async () => {
    const request = new Request("https://api.example.com/v1/posts", {
      headers: { "Cf-Access-Jwt-Assertion": "token" },
    });
    expect(await noEditorAuth.authenticate(request)).toBeNull();
  });
});
