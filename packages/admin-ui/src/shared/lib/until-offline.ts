import { onlineManager } from "@tanstack/react-query";

/**
 * `refetching` が終わるか、オフラインになるまで待つ。
 *
 * オフラインの間、TanStack Query は取得を止めてつながるのを待つので、断られた理由を見せる前の取り直しをそのまま待つと、
 * つながるまで理由が出ない。止めた取得は残り、つながれば続く
 */
export function untilOffline(refetching: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      unsubscribe();
      resolve();
    };
    const unsubscribe = onlineManager.subscribe((online) => {
      if (!online) {
        finish();
      }
    });
    if (!onlineManager.isOnline()) {
      finish();
    }
    // 取り直しの失敗は取得の側に残るので、ここでは終わったことだけを見る
    void refetching.then(finish, finish);
  });
}
