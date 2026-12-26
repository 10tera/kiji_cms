import { useState } from "react";

/**
 * 表の行のボタンから開くダイアログの状態。ダイアログは行の外に置く
 * （行の中に置くと、取り直しで行が消えたときに（ほかの人が削除したなど）、理由を見せないまま閉じてしまう）
 */
export function useRowDialog<T>() {
  // 開いたときの行の内容。閉じる動きの間も中身を出しておくために、開いているかとは別に持つ。
  // session は開くたびに変わる番号。閉じる動きの途中で開き直しても、前の入力を引き継がないように、ダイアログの key にする
  const [target, setTarget] = useState<{ item: T; session: number }>();
  const [open, setOpen] = useState(false);
  return {
    target,
    open,
    setOpen,
    openFor: (item: T) => {
      setTarget((previous) => ({
        item,
        session: (previous?.session ?? 0) + 1,
      }));
      setOpen(true);
    },
  };
}
