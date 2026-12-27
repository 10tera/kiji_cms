import { useMessages } from "@/shared/lib/i18n";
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
import { messages } from "./messages";

/** 送っている途中のものの種類。`save` は保存と公開、`action` は非公開・削除・スラッグの変更 */
export type SendingKind = "save" | "action";

interface LeaveDialogProps {
  open: boolean;
  /** 送っている途中のもの。なければ undefined。`upload` は、変更はないが、画像を送っている途中 */
  sending: SendingKind | "upload" | undefined;
  /** 画面に残る（ボタンのほか、Esc で閉じたとき） */
  onStay: () => void;
  /** 入力を捨てて移動する */
  onLeave: () => void;
}

/** 保存していない変更があるか、画像を送っている途中のまま、ほかの画面へ移ろうとしたときの確認 */
export function LeaveDialog({
  open,
  sending,
  onStay,
  onLeave,
}: LeaveDialogProps) {
  const { leave } = useMessages(messages);
  const text =
    sending === "save"
      ? leave.sending
      : sending === "action"
        ? leave.acting
        : sending === "upload"
          ? leave.uploading
          : leave;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onStay();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.title}</AlertDialogTitle>
          <AlertDialogDescription>{text.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.stay}</AlertDialogCancel>
          <Button variant="destructive" onClick={onLeave}>
            {text.leave}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
