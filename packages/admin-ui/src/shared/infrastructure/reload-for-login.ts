// 管理 API から 401 を受けたときに、ページを読み込み直して Cloudflare Access のログインに戻す（ADR 0015 の論点 5）。
// Access の設定のミスなどで、読み込み直しても 401 が続くことがある。そのまま読み込み直すと止まらなくなるので、
// 直前に読み込み直してから間もないときは読み込み直さずに false を返す。そのときは、取得に失敗した画面が
// エラー（error-message.ts の「ログインが切れました…」）を表示する

/** 読み込み直したあと、もう一度は読み込み直さない時間 */
const COOLDOWN_MS = 30_000;
const STORAGE_KEY = "kiji:reloaded-for-login-at";

interface ReloadForLoginDeps {
  /** 読み込み直した時刻を、読み込み直したあとも残す場所（ブラウザでは sessionStorage） */
  storage: Pick<Storage, "getItem" | "setItem">;
  /** 今の時刻（UNIX 時刻のミリ秒） */
  now: () => number;
  reload: () => void;
}

/** 読み込み直したら true、直前に読み込み直したばかりで見送ったら false */
export function reloadForLogin(deps: ReloadForLoginDeps): boolean {
  const now = deps.now();
  try {
    const last = Number(deps.storage.getItem(STORAGE_KEY));
    if (Number.isFinite(last) && last > 0 && now - last < COOLDOWN_MS) {
      return false;
    }
    deps.storage.setItem(STORAGE_KEY, String(now));
  } catch {
    // ストレージが使えない（Cookie をすべてブロックしている、容量の上限など）と、読み込み直したことを覚えられず、
    // 止まらなくなるのを防げないので、読み込み直さない。画面のエラーの表示から、利用者が自分で読み込み直せる。
    // ここで投げると、TanStack Query の onError から元の ApiError の代わりにこの例外が伝わってしまう
    return false;
  }
  deps.reload();
  return true;
}

/** ブラウザの sessionStorage・時計・location で reloadForLogin を呼ぶ */
export function reloadForLoginInBrowser(): boolean {
  return reloadForLogin({
    // sessionStorage を読むだけで例外になる環境があるので、使うときに読む
    storage: {
      getItem: (key) => sessionStorage.getItem(key),
      setItem: (key, value) => sessionStorage.setItem(key, value),
    },
    now: () => Temporal.Now.instant().epochMilliseconds,
    reload: () => location.reload(),
  });
}
