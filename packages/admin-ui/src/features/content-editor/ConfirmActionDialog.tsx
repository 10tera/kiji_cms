import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useMessages } from "@/shared/lib/i18n";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import { messages } from "./messages";

interface ConfirmActionDialogProps {
  /** 開くボタンを出すか。操作が済んで出さなくなっても、閉じる動きとフォーカスのために、この部品は残しておく */
  available: boolean;
  /** 開くボタンを押せなくするか */
  disabled: boolean;
  openLabel: string;
  title: string;
  description: string;
  submitLabel: string;
  /** 操作をする。失敗したら例外を投げる */
  onSubmit: () => Promise<void>;
  /** 失敗を、画面に出す文言に変える */
  describeError: (error: unknown) => string;
  /** 送っている間に画面を離れたあとで失敗したときの文言。どの画面で見ても分かるように書く */
  failedAfterLeaving: string;
  /** 操作が済んで、開いたときのボタンが消えたときに、フォーカスを移す先 */
  fallbackFocusRef: React.RefObject<HTMLElement | null>;
}

/** 元に戻せないことのある操作（非公開と削除）を、確認してから行うボタンとダイアログ */
export function ConfirmActionDialog({
  available,
  disabled,
  openLabel,
  title,
  description,
  submitLabel,
  onSubmit,
  describeError,
  failedAfterLeaving,
  fallbackFocusRef,
}: ConfirmActionDialogProps) {
  const text = useMessages(messages);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const doneRef = useRef(false);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // 済んだあとの状態で文言が変わらないように、閉じる動きの間も、開いたときのものを見せる
  const [shownDescription, setShownDescription] = useState(description);

  const submit = async () => {
    setSending(true);
    setError(undefined);
    try {
      await onSubmit();
      doneRef.current = true;
      setOpen(false);
    } catch (failure) {
      if (mountedRef.current) {
        setError(describeError(failure));
      } else {
        // 黙っていると、済んだものと思われてしまう。読み終える前に消えないように、閉じるまで出しておく
        toast.error(failedAfterLeaving, {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに理由を見られなくなる
        if (sending) {
          return;
        }
        if (next) {
          doneRef.current = false;
          setError(undefined);
          setShownDescription(description);
        }
        setOpen(next);
      }}
    >
      {available && (
        <AlertDialogTrigger
          disabled={disabled}
          render={<Button variant="destructive" />}
        >
          {openLabel}
        </AlertDialogTrigger>
      )}
      <AlertDialogContent
        className="wrap-anywhere"
        finalFocus={() => (doneRef.current ? fallbackFocusRef.current : true)}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{shownDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError>{error}</FieldError>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={sending}
            focusableWhenDisabled
            onClick={() => void submit()}
          >
            {submitLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
