import type { Auth } from "../domain/adapters";

/**
 * 誰も編集者として認証しない `Auth`。公開 API（public-worker）は編集者のログインを扱わないので、
 * `Adapters` の `auth` にこれを渡す。API キーの検証は `Auth` ではなく、api-public のミドルウェアが `verifyApiKey` で行う
 * （TODO.md Phase 1「公開 API」）。どの環境でも同じなので core に置く。
 */
export const noEditorAuth: Auth = {
  authenticate: async () => null,
};
