import { useBlocker } from "@tanstack/react-router";
import { useImperativeHandle, useRef, useState } from "react";
import {
  type ContentEditorHandle,
  LeaveDialog,
  type SendingKind,
} from "@/features/content-editor";

export interface LeaveGuardHandle {
  /**
   * 確認の答えを待っていれば、画面に残ると決まってから `move` を呼ぶ（離れると決まったら呼ばない）。待っていなければすぐに呼ぶ。
   * ブラウザの「戻る」では、確認している間の URL は先に移動先に変わっている。その間に移動すると、移動先の履歴を
   * 上書きしてしまう
   */
  moveWhenSettled: (move: () => void) => void;
  /**
   * 今の移動を、この部品が確認したか。確認している間に保存が終わると「変更なし」に変わるので、ほかの確認を重ねて
   * 出さないように、変更の有無ではなくこれで見分ける
   */
  hasAsked: () => boolean;
}

/**
 * 保存していない変更があれば、ほかの画面へ移る前に確認する。タブを閉じるときと再読み込みでは、ブラウザの確認を出す
 * （文言は変えられない）
 */
export function LeaveGuard({
  editorRef,
  saveFailed,
  ref,
}: {
  editorRef: React.RefObject<ContentEditorHandle | null>;
  /** 最後の保存が失敗したか。確認している間に失敗したら、待っても保存されないことが分かる文言に変える */
  saveFailed: boolean;
  ref?: React.Ref<LeaveGuardHandle>;
}) {
  const [sending, setSending] = useState<SendingKind>();
  const confirmingRef = useRef(false);
  const askedRef = useRef(false);
  const pendingMoveRef = useRef<() => void>(undefined);
  // 打つたびに描き直さなくて済むように、変更があるかは離れるときに調べる
  const hasUnsavedChanges = () =>
    editorRef.current?.hasUnsavedChanges() ?? false;
  const blocker = useBlocker({
    shouldBlockFn: () => {
      askedRef.current = hasUnsavedChanges();
      if (!askedRef.current) {
        return false;
      }
      confirmingRef.current = true;
      setSending(editorRef.current?.sending());
      return true;
    },
    enableBeforeUnload: hasUnsavedChanges,
    withResolver: true,
  });

  useImperativeHandle(ref, () => ({
    hasAsked: () => askedRef.current,
    moveWhenSettled: (move) => {
      if (confirmingRef.current) {
        pendingMoveRef.current = move;
      } else {
        move();
      }
    },
  }));

  const settle = () => {
    confirmingRef.current = false;
    const move = pendingMoveRef.current;
    pendingMoveRef.current = undefined;
    move?.();
  };

  const stay = () => {
    if (blocker.status !== "blocked") {
      return;
    }
    if (blocker.action === "PUSH" || blocker.action === "REPLACE") {
      blocker.reset();
      settle();
    } else {
      // 「戻る」「進む」では、ルーターが URL を元に戻し終えるのを待つ
      window.addEventListener("popstate", settle, { once: true });
      blocker.reset();
    }
  };

  return (
    <LeaveDialog
      open={blocker.status === "blocked"}
      sending={sending === "save" && saveFailed ? undefined : sending}
      onStay={stay}
      onLeave={() => {
        confirmingRef.current = false;
        pendingMoveRef.current = undefined;
        blocker.proceed?.();
      }}
    />
  );
}
