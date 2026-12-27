import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { ApiKeySummary } from "@/data/api-keys";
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

interface RevokeApiKeyDialogProps {
  /** 使う側は、開くたびに key を変えて新しく始める */
  apiKey: Pick<ApiKeySummary, "id" | "name" | "keyPrefix">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 失効させる。失敗したら例外を投げる */
  onRevoke: (id: string) => Promise<unknown>;
  /** 失効させると行のボタンが消えるので、閉じたあとのフォーカスを移す先 */
  fallbackFocusRef: React.RefObject<HTMLElement | null>;
}

/** API キーを失効させる確認のダイアログ */
export function RevokeApiKeyDialog({
  apiKey: { id, name, keyPrefix },
  open,
  onOpenChange,
  onRevoke,
  fallbackFocusRef,
}: RevokeApiKeyDialogProps) {
  const text = useMessages(messages);
  const [error, setError] = useState<string>();
  const [isRevoking, setIsRevoking] = useState(false);
  const revokedRef = useRef(false);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const submit = async () => {
    setError(undefined);
    setIsRevoking(true);
    try {
      await onRevoke(id);
    } catch (failure) {
      if (mountedRef.current) {
        setError(errorMessage(failure));
      } else {
        // 黙っていると、使えなくなったものと思われてしまう。読み終える前に消えないように、閉じるまで出しておく
        toast.error(formatMessage(text.revoke.failedAfterLeaving, { name }), {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      }
      setIsRevoking(false);
      return;
    }
    revokedRef.current = true;
    setIsRevoking(false);
    toast.success(formatMessage(text.revoke.revoked, { name }));
    onOpenChange(false);
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに理由を見られなくなる
        if (!isRevoking) {
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent
        className="wrap-anywhere"
        finalFocus={() =>
          revokedRef.current ? fallbackFocusRef.current : true
        }
      >
        <AlertDialogHeader>
          <AlertDialogTitle>
            {formatMessage(text.revoke.title, { name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {formatMessage(text.revoke.description, { keyPrefix })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError>{error}</FieldError>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={isRevoking}
            focusableWhenDisabled
            onClick={() => void submit()}
          >
            {text.revoke.submit}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
