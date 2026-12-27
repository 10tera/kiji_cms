import { useBlocker, useRouter } from "@tanstack/react-router";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  type ContentEditorHandle,
  LeaveDialog,
  type SendingKind,
} from "@/features/content-editor";
import type { ImagePickerHandle } from "./-ImagePicker";

export interface LeaveGuardHandle {
  /**
   * 確認の答えを待っているか、移動先を読み込んでいる途中なら、画面に残ると決まってから `move` を呼ぶ（離れたら呼ばない）。
   * どちらでもなければすぐに呼ぶ。ブラウザの「戻る」では、確認している間の URL は先に移動先に変わっている。その間に移動すると、
   * 移動先の履歴を上書きしてしまう
   */
  moveWhenSettled: (move: () => void) => void;
}

/** 答えを待っている確認 */
interface Question {
  /** ルーターに、移動を止めるかを答える */
  answer: (block: boolean) => void;
  /** 「戻る」「進む」で履歴をいくつ動いたか。リンクなどでの移動なら undefined */
  delta: number | undefined;
  /** 確認が出ている間に、ブラウザの「進む」などで、この画面の履歴に自分で戻ってきたか */
  returned: boolean;
}

/**
 * 保存していない変更があるか、画像を送っている途中なら、ほかの画面へ移る前に確認する。タブを閉じるときと再読み込みでは、ブラウザの確認を出す
 * （文言は変えられない）
 */
export function LeaveGuard({
  editorRef,
  pickerRef,
  saveFailed,
  ref,
}: {
  editorRef: React.RefObject<ContentEditorHandle | null>;
  pickerRef: React.RefObject<ImagePickerHandle | null>;
  /** 最後の保存が失敗したか。確認している間に失敗したら、待っても保存されないことが分かる文言に変える */
  saveFailed: boolean;
  ref?: React.Ref<LeaveGuardHandle>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState<SendingKind | "upload">();
  const questionRef = useRef<Question>(undefined);
  /** 離れると決まって移動先を読み込んでいるか、その間に戻ってきて読み込み直している途中か。どちらの間もこの画面は残っている */
  const leavingRef = useRef(false);
  /** 「戻る」で離れる途中に、続けてリンクで離れたか。この画面の履歴は上書きされていて、戻れない */
  const entryLostRef = useRef(false);
  const pendingMoveRef = useRef<() => void>(undefined);
  // 打つたびに描き直さなくて済むように、変更があるかは離れるときに調べる
  const hasUnsavedChanges = () =>
    editorRef.current?.hasUnsavedChanges() ?? false;

  const dropQuestion = () => {
    questionRef.current = undefined;
    setOpen(false);
  };

  /** 今の履歴から、この画面の履歴までの移動量。離れると決めたあとの読み込み中でなければ 0 */
  const deltaToHere = () => {
    const { resolvedLocation } = router.state;
    return resolvedLocation
      ? entryOf(resolvedLocation.state).index -
          entryOf(router.history.location.state).index
      : 0;
  };

  /** 離れると決まった。`delta` は「戻る」「進む」での移動量で、リンクなら undefined */
  const startLeaving = (delta: number | undefined) => {
    leavingRef.current = true;
    entryLostRef.current ||= delta === undefined && deltaToHere() > 0;
  };

  // ルーターの withResolver は使わない。確認が出ている間に「進む」でこの画面に戻ると、ルーターは移動量 0 の移動として
  // もう一度聞いてくる。それを止めると history.go(0) を呼び、ページを読み込み直してしまう
  useBlocker({
    shouldBlockFn: ({ action }) => {
      const delta =
        action === "PUSH" || action === "REPLACE"
          ? undefined
          : entryOf(window.history.state).index -
            entryOf(router.history.location.state).index;
      if (delta === 0) {
        if (questionRef.current) {
          questionRef.current.returned = true;
        }
        return false;
      }
      // 移動先を読み込んでいる間に、この画面に戻ってきた。入力は消えないので聞かない。
      // 読み込みが済むまで、resolvedLocation はこの画面を指したままになる
      const { resolvedLocation } = router.state;
      if (
        delta !== undefined &&
        resolvedLocation &&
        entryOf(window.history.state).key ===
          entryOf(resolvedLocation.state).key
      ) {
        dropQuestion();
        leavingRef.current = true;
        return false;
      }
      const unsaved = hasUnsavedChanges();
      if (!unsaved && !pickerRef.current?.isUploading()) {
        // 前の確認が出たままなら、もう答えても意味がないので捨てる
        dropQuestion();
        startLeaving(delta);
        return false;
      }
      // 両方あっても聞くのは 1 回にし、入力が消えるほうを伝える
      setSending(unsaved ? editorRef.current?.sending() : "upload");
      setOpen(true);
      return new Promise<boolean>((answer) => {
        // 確認が出ている間にさらに「戻る」を押したら、新しいほうに答える。古いほうに答えると、履歴を二重に動かしてしまう
        questionRef.current = { answer, delta, returned: false };
      });
    },
    enableBeforeUnload: hasUnsavedChanges,
  });

  const settle = () => {
    if (questionRef.current || leavingRef.current) {
      return;
    }
    const move = pendingMoveRef.current;
    pendingMoveRef.current = undefined;
    move?.();
  };

  useImperativeHandle(ref, () => ({
    moveWhenSettled: (move) => {
      pendingMoveRef.current = move;
      settle();
    },
  }));

  // 移動先の読み込みが終わったとき。パスが変わらなければ、戻ってきたなどで、同じ画面がそのまま残っている
  useEffect(() =>
    router.subscribe("onResolved", ({ pathChanged }) => {
      if (!leavingRef.current) {
        return;
      }
      leavingRef.current = false;
      entryLostRef.current = false;
      if (pathChanged) {
        pendingMoveRef.current = undefined;
      }
      settle();
    }),
  );

  /** 先に離れると決めて、移動先を読み込んでいる途中なら、それも取り消してこの画面に戻る */
  const cancelLeaving = () => {
    const { resolvedLocation } = router.state;
    const delta = deltaToHere();
    const lost = entryLostRef.current && resolvedLocation !== undefined;
    // 戻り終えるまでは、離れるときと同じく待たせる（onResolved で settle する）
    leavingRef.current = lost || delta !== 0;
    if (lost) {
      router.history.push(resolvedLocation.href, undefined, {
        ignoreBlocker: true,
      });
    } else if (delta !== 0) {
      router.history.go(delta, { ignoreBlocker: true });
    }
  };

  const stay = () => {
    const question = questionRef.current;
    if (!question) {
      return;
    }
    setOpen(false);
    const close = () => {
      questionRef.current = undefined;
      cancelLeaving();
      settle();
    };
    if (question.returned) {
      close();
      return;
    }
    if (question.delta === undefined) {
      question.answer(true);
      close();
    } else {
      // 「戻る」「進む」では、ルーターが URL を元に戻し終えるのを待つ
      window.addEventListener("popstate", close, { once: true });
      question.answer(true);
    }
  };

  return (
    <LeaveDialog
      open={open}
      sending={sending === "save" && saveFailed ? undefined : sending}
      onStay={stay}
      onLeave={() => {
        const question = questionRef.current;
        if (!question) {
          return;
        }
        dropQuestion();
        startLeaving(question.delta);
        if (question.returned && question.delta !== undefined) {
          // もうこの画面の履歴に戻っているので、改めて同じだけ動く
          router.history.go(question.delta, { ignoreBlocker: true });
        } else {
          question.answer(false);
        }
      }}
    />
  );
}

/** ルーターが履歴に付けた番号とキー。番号がなければ、ルーターと同じく 0 とみなす */
function entryOf(state: { __TSR_index?: number; __TSR_key?: string } | null) {
  // oxlint-disable-next-line no-underscore-dangle -- ルーターが決めた名前で、ほかに読む方法がない
  return { index: state?.__TSR_index ?? 0, key: state?.__TSR_key };
}
