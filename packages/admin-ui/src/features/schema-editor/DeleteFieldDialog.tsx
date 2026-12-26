import { useRef, useState } from "react";
import { toast } from "sonner";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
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
import { removeField } from "./field-edits";
import { messages } from "./messages";
import type { SaveFieldsInput } from "./use-save-fields";

interface DeleteFieldDialogProps {
  /**
   * 今のコレクション。追加と同じく、開いている間に取り直されたら新しいものを渡す（1 つ除くだけで、ほかの人の変更を
   * 上書きしない）
   */
  collection: CollectionDetail;
  /** 開いたときのコレクションの ID。同じ名前の別のコレクションに変わっていても、そちらからは消さない */
  collectionId: string;
  /** 開いたときのフィールド。表から消えたあとは、閉じるまでこれを表示に使う */
  field: CollectionDetail["fields"][number];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 保存する。失敗したら例外を投げる */
  onSave: (input: SaveFieldsInput) => Promise<unknown>;
  /** 開いたときのボタンが表から消えたときに、閉じたあとのフォーカスを移す先 */
  fallbackFocusRef: React.RefObject<HTMLElement | null>;
}

/** フィールドを削除する確認のダイアログ。使う側は、開くたびに key を変えて新しく始める */
export function DeleteFieldDialog({
  collection,
  collectionId,
  field,
  open,
  onOpenChange,
  onSave,
  fallbackFocusRef,
}: DeleteFieldDialogProps) {
  const text = useMessages(messages);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  /** 保存の結果が `collection` に届く前に閉じても、フォーカスを正しく移せるようにする */
  const deletedRef = useRef(false);
  const replaced = collection.id !== collectionId;
  const rest = replaced ? undefined : removeField(collection.fields, field.id);
  const goneMessage = replaced ? text.notFound : text.delete.alreadyDeleted;
  // 競合のあとでほかの人の変更に気づけるように、今の表示名を見せる
  const { label } =
    (rest && collection.fields.find(({ id }) => id === field.id)) ?? field;

  const submit = async () => {
    if (!rest) {
      setError(goneMessage);
      return;
    }
    setDeleting(true);
    setError(undefined);
    try {
      await onSave({
        id: collectionId,
        name: collection.name,
        version: collection.version,
        fields: rest,
      });
      deletedRef.current = true;
      toast.success(formatMessage(text.delete.deleted, { label }));
      onOpenChange(false);
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : undefined;
      setError(
        code === "version_conflict"
          ? text.delete.versionConflict
          : code === "not_found"
            ? text.notFound
            : errorMessage(failure),
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに理由を見られなくなる
        if (!deleting) {
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent
        className="wrap-anywhere"
        finalFocus={() =>
          deletedRef.current || !rest ? fallbackFocusRef.current : true
        }
      >
        <AlertDialogHeader>
          <AlertDialogTitle>
            {formatMessage(text.delete.title, { label })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {formatMessage(text.delete.description, { id: field.id })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {/* 競合のあとの取り直しで消えていたら、もう一度押すようには案内しない */}
        <FieldError>
          {error !== undefined && !rest ? goneMessage : error}
        </FieldError>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={deleting}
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
