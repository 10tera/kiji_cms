import { describe, expect, it } from "vitest";
import {
  apiKeyPrefix,
  createApiKeyValue,
  hashApiKey,
  looksLikeApiKey,
} from "./api-key";

describe("createApiKeyValue", () => {
  it("kiji_ と、読み間違えにくい 40 文字の英小文字と数字にする", () => {
    expect(createApiKeyValue()).toMatch(/^kiji_[a-km-np-z2-9]{40}$/);
  });

  it("呼ぶたびに違う値になる", () => {
    const values = Array.from({ length: 100 }, () => createApiKeyValue());
    expect(new Set(values).size).toBe(100);
  });

  it("乱数の長さが違えば例外にする（短いキーを作らない）", () => {
    expect(() => createApiKeyValue(new Uint8Array(39))).toThrow(RangeError);
  });
});

describe("looksLikeApiKey", () => {
  it("作ったキーは true、kiji_ で始まらない文字列は false", () => {
    expect(looksLikeApiKey(createApiKeyValue())).toBe(true);
    expect(looksLikeApiKey("sk_abc")).toBe(false);
    expect(looksLikeApiKey("")).toBe(false);
  });
});

describe("apiKeyPrefix", () => {
  it("kiji_ と 8 文字だけを残す", () => {
    const value = createApiKeyValue(new Uint8Array(40));
    expect(apiKeyPrefix(value)).toBe("kiji_aaaaaaaa");
  });
});

describe("hashApiKey", () => {
  it("SHA-256 を 16 進数の小文字にする", async () => {
    // FIPS 180-4 の例（"abc"）
    expect(await hashApiKey("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
