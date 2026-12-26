import type { Clock } from "../domain/adapters";
import {
  type ApiKey,
  apiKeyPrefix,
  createApiKeyValue,
  hashApiKey,
  type NewApiKey,
} from "../domain/api-key";
import type { Editor } from "../domain/editor";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
import { createUuidV7 } from "../domain/uuid-v7";

// 公開 API のキーの管理用のサービス（ADR 0011・0015・0016）。どの操作も最初に `can()` を呼び、許されていなければ `forbidden` を返す（ADR 0020）

/** 発行したばかりのキー。値（`key`）が手に入るのはこのときだけで、あとから取り出す方法はない */
export interface IssuedApiKey extends ApiKey {
  readonly key: string;
}

/** 失効したものも含めて、すべてのキーを新しい順に返す */
export async function listApiKeys(
  { repositories }: { repositories: Repositories },
  editor: Editor,
): Promise<Result<ApiKey[], ServiceError<"forbidden">>> {
  if (!can(editor, "apiKey:read")) {
    return err({ code: "forbidden" });
  }
  return ok(await repositories.apiKeys.list());
}

/** 発行する。入力は `newApiKeySchema` を通したものを渡す */
export async function issueApiKey(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  { name }: NewApiKey,
): Promise<Result<IssuedApiKey, ServiceError<"forbidden">>> {
  if (!can(editor, "apiKey:create")) {
    return err({ code: "forbidden" });
  }
  const now = clock.now();
  const key = createApiKeyValue();
  const apiKey: ApiKey = {
    id: createUuidV7(now),
    name,
    keyPrefix: apiKeyPrefix(key),
    createdAt: now,
    revokedAt: null,
  };
  // 値そのものはリポジトリに渡さない（DB に残すのはハッシュだけ。ADR 0016）
  await repositories.apiKeys.insert(apiKey, await hashApiKey(key));
  return ok({ ...apiKey, key });
}

/** 失効させる。すでに失効していれば何も変えずに成功にする（失効日時は最初のまま） */
export async function revokeApiKey(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  id: string,
): Promise<Result<void, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "apiKey:revoke")) {
    return err({ code: "forbidden" });
  }
  return repositories.apiKeys.revoke(id, clock.now());
}
