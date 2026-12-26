import { useRef, useState } from "react";
import { toast } from "sonner";
import type { CollectionSummary } from "@/data/collections";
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
import { FieldError } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { messages } from "./messages";
import type { DeleteCollectionInput } from "./use-delete-collection";

interface DeleteCollectionDialogProps {
  /** 削除を始めたときのコレクション（使う側は、開くたびに key を変えて新しく始める） */
  collection: CollectionSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 削除する。失敗したら例外を投げる */
  onDelete: (input: DeleteCollectionInput) => Promise<unknown>;
  /** 開いたときのボタンが一覧から消えたときに、閉じたあとのフォーカスを移す先 */
  fallbackFocusRef: React.RefObject<HTMLElement | null>;
}

/** コレクションを中身ごと削除する確認のダイアログ。名前を入力させてから消す（ADR 0011） */
export function DeleteCollectionDialog({
  collection,
  open,
  onOpenChange,
  onDelete,
  fallbackFocusRef,
}: DeleteCollectionDialogProps) {
  const text = useMessages(messages);
  /** 欄に結び付かない失敗（通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  /** 行が一覧から消えた（消えたかもしれない）か */
  const rowGoneRef = useRef(false);
  const form = useAppForm({
    defaultValues: { name: "" },
    onSubmit: async () => {
      setSubmitError(undefined);
      try {
        await onDelete({ id: collection.id, name: collection.name });
      } catch (error) {
        const notFound =
          error instanceof ApiError && error.code === "not_found";
        if (notFound) {
          rowGoneRef.current = true;
        }
        setSubmitError(notFound ? text.notFound : errorMessage(error));
        return;
      }
      rowGoneRef.current = true;
      toast.success(
        formatMessage(text.delete.deleted, { label: collection.label }),
      );
      onOpenChange(false);
    },
  });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに理由を見られなくなる
        if (!form.state.isSubmitting) {
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent
        className="wrap-anywhere"
        finalFocus={() =>
          rowGoneRef.current ? fallbackFocusRef.current : true
        }
      >
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {formatMessage(text.delete.title, { label: collection.label })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {formatMessage(text.delete.description, {
                name: collection.name,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form.AppField
            name="name"
            validators={{
              // 入力の途中で誤りを出さないように、送るときにだけ確かめる
              onSubmit: ({ value }) =>
                value === collection.name ? undefined : text.delete.mismatch,
            }}
          >
            {(field) => (
              <field.TextField
                label={formatMessage(text.delete.confirmLabel, {
                  name: collection.name,
                })}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            )}
          </form.AppField>
          <FieldError>{submitError}</FieldError>
          <AlertDialogFooter>
            <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
            <form.AppForm>
              <form.SubmitButton variant="destructive">
                {text.delete.submit}
              </form.SubmitButton>
            </form.AppForm>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
