import type { Clock } from "../domain/adapters";

/**
 * 実行環境の時計をそのまま使う `Clock`。Workers も Node 26 もネイティブの Temporal を持つので、
 * 環境ごとのアダプタに分けずに core に置く（ADR 0005）。
 */
export const systemClock: Clock = {
  now: () => Temporal.Now.instant(),
};
