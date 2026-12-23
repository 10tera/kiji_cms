import type { Storage } from "../domain/adapters";

/**
 * `get` だけを通し、`put`・`delete` を投げる `Storage` に包む。公開 API は読み取り専用（AGENTS.md の不変条件）なので、
 * public-worker はこれで包んだストレージを渡し、api-public のコードから誤って書き込めないようにする。
 * どの環境でも同じなので core に置く。
 */
export function readOnlyStorage(storage: Storage): Storage {
  return {
    get: (key) => storage.get(key),
    put: async () => {
      throw new Error("このストレージは読み取り専用です");
    },
    delete: async () => {
      throw new Error("このストレージは読み取り専用です");
    },
  };
}
