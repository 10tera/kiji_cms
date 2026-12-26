import {
  createLocalJWKSet,
  type CryptoKey,
  errors,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  SignJWT,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { createAccessAuth } from "./access-auth";

const TEAM_DOMAIN = "https://example.cloudflareaccess.com";
const AUDIENCE = "aud-tag-123";

let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;
let auth: ReturnType<typeof createAccessAuth>;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  const other = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  otherPrivateKey = other.privateKey;
  const jwk = {
    ...(await exportJWK(pair.publicKey)),
    kid: "key-1",
    alg: "RS256",
  };
  auth = createAccessAuth(
    { teamDomain: TEAM_DOMAIN, audience: AUDIENCE },
    createLocalJWKSet({ keys: [jwk] }),
  );
});

function sign(
  payload: JWTPayload,
  options: {
    key?: CryptoKey;
    issuer?: string;
    audience?: string;
    expiresIn?: string;
  } = {},
) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "RS256", kid: "key-1" })
    .setIssuer(options.issuer ?? TEAM_DOMAIN)
    .setAudience(options.audience ?? AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "5m")
    .sign(options.key ?? privateKey);
}

function requestWith(token?: string) {
  return new Request("https://admin.example.com/api/contents", {
    headers: token ? { "Cf-Access-Jwt-Assertion": token } : {},
  });
}

const editor = { sub: "user-1", email: "editor@example.com" };

describe("createAccessAuth", () => {
  it("正しい JWT から認証の結果（sub を authId に、email）を返す", async () => {
    const token = await sign(editor);
    expect(await auth.authenticate(requestWith(token))).toEqual({
      authId: "user-1",
      email: "editor@example.com",
    });
  });

  it("ヘッダーがなければ null を返す", async () => {
    expect(await auth.authenticate(requestWith())).toBeNull();
  });

  it("別の鍵で署名された JWT は null を返す", async () => {
    const token = await sign(editor, { key: otherPrivateKey });
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("aud が違う JWT（別の Access アプリのもの）は null を返す", async () => {
    const token = await sign(editor, { audience: "another-app" });
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("iss が違う JWT（別のチームのもの）は null を返す", async () => {
    const token = await sign(editor, {
      issuer: "https://evil.cloudflareaccess.com",
    });
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("期限切れの JWT は null を返す", async () => {
    const token = await sign(editor, { expiresIn: "-1m" });
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("HS256 に書き換えた JWT は null を返す", async () => {
    const token = await new SignJWT(editor)
      .setProtectedHeader({ alg: "HS256", kid: "key-1" })
      .setIssuer(TEAM_DOMAIN)
      .setAudience(AUDIENCE)
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("a".repeat(32)));
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("壊れた JWT は null を返す", async () => {
    expect(await auth.authenticate(requestWith("not-a-jwt"))).toBeNull();
  });

  it("email がない JWT は null を返す", async () => {
    const token = await sign({ sub: "service-token" });
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("チームのドメインの末尾にスラッシュがあっても検証できる", async () => {
    const pair = await generateKeyPair("RS256");
    const jwk = {
      ...(await exportJWK(pair.publicKey)),
      kid: "key-1",
      alg: "RS256",
    };
    const slashed = createAccessAuth(
      { teamDomain: `${TEAM_DOMAIN}/`, audience: AUDIENCE },
      createLocalJWKSet({ keys: [jwk] }),
    );
    const token = await sign(editor, { key: pair.privateKey });
    expect(await slashed.authenticate(requestWith(token))).not.toBeNull();
  });
  it("exp のない JWT は null を返す", async () => {
    const token = await new SignJWT(editor)
      .setProtectedHeader({ alg: "RS256", kid: "key-1" })
      .setIssuer(TEAM_DOMAIN)
      .setAudience(AUDIENCE)
      .sign(privateKey);
    expect(await auth.authenticate(requestWith(token))).toBeNull();
  });

  it("sub や email が空文字の JWT は null を返す", async () => {
    const noSub = await sign({ sub: "", email: "editor@example.com" });
    const noEmail = await sign({ sub: "user-1", email: "" });
    expect(await auth.authenticate(requestWith(noSub))).toBeNull();
    expect(await auth.authenticate(requestWith(noEmail))).toBeNull();
  });

  it("公開鍵を取れないとき（certs の障害）は null にせずに投げる", async () => {
    const failing = createAccessAuth(
      { teamDomain: TEAM_DOMAIN, audience: AUDIENCE },
      async () => {
        throw new errors.JOSEError(
          "Expected 200 OK from the JSON Web Key Set HTTP response",
        );
      },
    );
    const token = await sign(editor);
    await expect(failing.authenticate(requestWith(token))).rejects.toThrow(
      errors.JOSEError,
    );
  });

  it("公開鍵の取得がタイムアウトしたときも投げる", async () => {
    const timeout = createAccessAuth(
      { teamDomain: TEAM_DOMAIN, audience: AUDIENCE },
      async () => {
        throw new errors.JWKSTimeout();
      },
    );
    const token = await sign(editor);
    await expect(timeout.authenticate(requestWith(token))).rejects.toThrow(
      errors.JWKSTimeout,
    );
  });

  it("チームのドメインが https:// で始まらなければ、作るときに投げる", () => {
    expect(() =>
      createAccessAuth({
        teamDomain: "example.cloudflareaccess.com",
        audience: AUDIENCE,
      }),
    ).toThrow("https://");
  });
});
