import { hashApiKey, looksLikeApiKey } from "../domain/api-key";
import type { PublicRepositories } from "../domain/repositories";

/**
 * 公開 API のキーが有効か（ADR 0016 の論点 4）。公開 API の認証のミドルウェアが、リクエストのたびに呼ぶ。
 * キーがない・違う・失効したの区別は、呼ぶ側に返さない（どれも同じ 401 にし、キーが実在したかを教えないため）
 */
export async function verifyApiKey(
  { repositories }: { repositories: Pick<PublicRepositories, "apiKeys"> },
  value: string,
): Promise<boolean> {
  // 明らかにキーでないもの（別のサービスのトークンなど）では DB を引かない
  if (!looksLikeApiKey(value)) {
    return false;
  }
  return repositories.apiKeys.isActive(await hashApiKey(value));
}
