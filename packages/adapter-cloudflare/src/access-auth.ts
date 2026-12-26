import type { Auth } from "@kiji/core";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export interface AccessAuthOptions {
  /** Access のチームのドメイン（例: `https://example.cloudflareaccess.com`）。JWT の `iss` と一致する */
  teamDomain: string;
  /** Access アプリの AUD タグ。JWT の `aud` に入っている */
  audience: string;
}

// Access が JWT を付けるヘッダー。ブラウザからのリクエストには CF_Authorization クッキーも付くが、
// クッキーは必ず渡るとは限らないので、Cloudflare の文書に従ってヘッダーだけを見る
const JWT_HEADER = "Cf-Access-Jwt-Assertion";

// JWT そのものが不正なときに jose が投げるエラーのコード。これらは「認証できない」（null）として扱う。
// certs が取れない・遅い・壊れている（ERR_JOSE_GENERIC・ERR_JWKS_TIMEOUT・ERR_JWKS_INVALID）などは
// 含めない。障害なのに 401 に見えて気づけなくなるので、投げて 500 にする
const INVALID_TOKEN_CODES = new Set([
  "ERR_JWS_INVALID",
  "ERR_JWT_INVALID",
  "ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
  "ERR_JWT_EXPIRED",
  "ERR_JWT_CLAIM_VALIDATION_FAILED",
  "ERR_JOSE_ALG_NOT_ALLOWED",
  "ERR_JOSE_NOT_SUPPORTED",
  "ERR_JWKS_NO_MATCHING_KEY",
  "ERR_JWKS_MULTIPLE_MATCHING_KEYS",
]);

function isInvalidTokenError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    INVALID_TOKEN_CODES.has(error.code)
  );
}

// 公開鍵（JWKS）は isolate の中で使い回す。アダプタはリクエストごとに作るので、
// ここで持たないと毎回 certs を取りに行くことになる。jose が鍵の入れ替え（kid）時の引き直しとキャッシュを扱う
const remoteKeySets = new Map<string, JWTVerifyGetKey>();

function remoteKeySet(issuer: string): JWTVerifyGetKey {
  let keySet = remoteKeySets.get(issuer);
  if (!keySet) {
    keySet = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    remoteKeySets.set(issuer, keySet);
  }
  return keySet;
}

function normalizeTeamDomain(teamDomain: string): string {
  // `iss` は末尾のスラッシュなしの URL なので、設定に付いていても一致するようにそろえる
  const issuer = teamDomain.replace(/\/+$/, "");
  if (!issuer.startsWith("https://")) {
    throw new Error(
      `Access のチームのドメインは https:// で始まる URL で指定してください: ${teamDomain}`,
    );
  }
  return issuer;
}

/**
 * Cloudflare Access の JWT を検証して、認証の結果（`sub` と `email`）を返す `Auth`（ADR 0007・0009・0025）。
 *
 * `keySet` はテストで手元の鍵を渡すためのもの。省略すると、チームのドメインの certs から公開鍵を取る。
 */
export function createAccessAuth(
  { teamDomain, audience }: AccessAuthOptions,
  keySet?: JWTVerifyGetKey,
): Auth {
  const issuer = normalizeTeamDomain(teamDomain);
  const key = keySet ?? remoteKeySet(issuer);

  return {
    async authenticate(request) {
      const token = request.headers.get(JWT_HEADER);
      if (!token) {
        return null;
      }
      try {
        const { payload } = await jwtVerify(token, key, {
          issuer,
          audience,
          // Access の JWT は RS256。ほかのアルゴリズム（HS256 や none）への書き換えを受け付けない
          algorithms: ["RS256"],
          // jose は exp がないと期限を確かめないので、exp のない JWT を受け付けないようにする
          requiredClaims: ["exp", "sub", "email"],
        });
        const { sub, email } = payload;
        if (typeof sub !== "string" || sub === "") {
          return null;
        }
        if (typeof email !== "string" || email === "") {
          return null;
        }
        return { authId: sub, email };
      } catch (error) {
        if (isInvalidTokenError(error)) {
          return null;
        }
        throw error;
      }
    },
  };
}
