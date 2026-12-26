import { describe, expect, it, vi } from "vitest";
import { createApiKeyValue, hashApiKey } from "../domain/api-key";
import { verifyApiKey } from "./verify-api-key";

function setup(active: boolean) {
  const isActive = vi.fn<(keyHash: string) => Promise<boolean>>(
    async () => active,
  );
  return { isActive, adapters: { repositories: { apiKeys: { isActive } } } };
}

describe("verifyApiKey", () => {
  it.each([true, false])(
    "キーそのものではなくハッシュで照合し、結果（%s）を返す",
    async (active) => {
      const { isActive, adapters } = setup(active);
      const value = createApiKeyValue();

      expect(await verifyApiKey(adapters, value)).toBe(active);
      expect(isActive.mock.calls).toEqual([[await hashApiKey(value)]]);
    },
  );

  it("kiji_ で始まらない値では DB を引かずに拒否する", async () => {
    const { isActive, adapters } = setup(true);

    expect(await verifyApiKey(adapters, "other-token")).toBe(false);
    expect(isActive).not.toHaveBeenCalled();
  });
});
