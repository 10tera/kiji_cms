import type { ResponseCache } from "../domain/adapters";

/**
 * 何もキャッシュしない `ResponseCache`。公開 API のキャッシュの持ち方を決めるまで（TODO.md Phase 2
 * 「公開 API のスケール対策」）、Worker はこれを `Adapters` に渡す。どの環境でも同じなので core に置く。
 */
export const noOpResponseCache: ResponseCache = {
  get: async () => null,
  // 保存しない body を読まずに残すと、呼び出し側が clone() したときに片割れがメモリに溜まるので、取り消しておく
  put: async (_key, response) => {
    await response.body?.cancel();
  },
  delete: async () => {},
};
