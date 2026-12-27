import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { MediaDetail } from "@/data/media";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import { messages } from "./messages";

interface DeleteMediaDialogProps {
  media: Pick<MediaDetail, "id" | "filename" | "usageCount">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 削除する。失敗したら例外を投げる */
  onDelete: (id: string) => Promise<unknown>;
  onDeleted: () => void;
}

/** 画像を削除する確認のダイアログ */
export function DeleteMediaDialog({
  media: { id, filename, usageCount },
  open,
  onOpenChange,
  onDelete,
  onDeleted,
}: DeleteMediaDialogProps) {
  const text = useMessages(messages);
  const [error, setError] = useState<string>();
  const [isDeleting, setIsDeleting] = useState(false);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const submit = async () => {
    setError(undefined);
    setIsDeleting(true);
    try {
      await onDelete(id);
    } catch (failure) {
      if (mountedRef.current) {
        setError(errorMessage(failure));
      } else {
        // 黙っていると、消えたものと思われてしまう。読み終える前に消えないように、閉じるまで出しておく
        toast.error(
          formatMessage(text.delete.failedAfterLeaving, { filename }),
          { duration: Number.POSITIVE_INFINITY, closeButton: true },
        );
      }
      setIsDeleting(false);
      return;
    }
    setIsDeleting(false);
    toast.success(formatMessage(text.delete.deleted, { filename }));
    onOpenChange(false);
    onDeleted();
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに理由を見られなくなる
        if (!isDeleting) {
          setError(undefined);
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent className="wrap-anywhere">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {formatMessage(text.delete.title, { filename })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {text.delete.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError>{error}</FieldError>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            // 開いている間に使われたら、使わなくなるまで押しても消せない
            disabled={isDeleting || usageCount > 0}
            focusableWhenDisabled
            onClick={() => void submit()}
          >
            {text.delete.submit}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
