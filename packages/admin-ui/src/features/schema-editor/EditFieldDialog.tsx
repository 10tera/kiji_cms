import type { SchemaChangeConflicts } from "@kiji/core";
import { useRef, useState } from "react";
import { toast } from "sonner";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { FieldError, FieldGroup } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { ConflictList, type RenderContentLink } from "./ConflictList";
import { buildField, fieldEditErrors, toFieldDraft } from "./field-draft";
import { editField } from "./field-edits";
import { FieldSettings } from "./FieldSettings";
import { messages } from "./messages";
import { rejectedConflicts } from "./rejection";
import { RequiredSettings } from "./RequiredSettings";
import type { SaveFieldsInput } from "./use-save-fields";

interface EditFieldDialogProps {
  /**
   * 編集を始めたときのコレクション（使う側は、開くたびに key を変えて新しく始める）。開いている間に取り直されても、
   * 差し替えずに渡す（版だけが新しくなると、ほかの人の更新に気づかずに上書きしてしまう）
   */
  collection: CollectionDetail;
  /** 編集するフィールド。`collection` の中の 1 つ */
  field: CollectionDetail["fields"][number];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 保存する。失敗したら例外を投げる */
  onSave: (input: SaveFieldsInput) => Promise<unknown>;
  /** 保存を断られたときに見せる記事の、編集画面を開くリンク */
  renderContentLink: RenderContentLink;
}

/** フィールドの設定を変えるダイアログ。ID と種類は変えられないので、見せるだけにする（ADR 0011 の論点 2） */
export function EditFieldDialog({
  collection,
  field: original,
  open,
  onOpenChange,
  onSave,
  renderContentLink,
}: EditFieldDialogProps) {
  const text = useMessages(messages);
  /** 欄に結び付かない失敗（同時の更新、通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  /** 公開中の記事と食い違って断られたときの、合わない記事 */
  const [conflicts, setConflicts] = useState<SchemaChangeConflicts>();
  /** 既定値の日付が途中までか。空として届くので、空にしたと取り違えて保存しないようにする */
  const incompleteRef = useRef(false);
  const form = useAppForm({
    defaultValues: toFieldDraft(original),
    validators: {
      onChange: ({ value }) => {
        const fields = fieldEditErrors(value, original);
        return fields && { fields };
      },
      onSubmit: ({ value }) =>
        value.required && incompleteRef.current
          ? { fields: { default: text.required.defaultIncomplete } }
          : undefined,
    },
    onSubmit: async ({ value }) => {
      const edited = buildField(value, original);
      const fields = editField(collection.fields, edited);
      if (!fields) {
        onOpenChange(false);
        return;
      }
      const { id, name, version } = collection;
      try {
        await onSave({ id, name, version, fields });
      } catch (error) {
        const rejected = rejectedConflicts(error);
        if (rejected) {
          setConflicts(rejected);
          return;
        }
        const code = error instanceof ApiError ? error.code : undefined;
        setSubmitError(
          code === "version_conflict"
            ? text.edit.versionConflict
            : code === "not_found"
              ? text.notFound
              : errorMessage(error),
        );
        return;
      }
      toast.success(formatMessage(text.edit.saved, { label: edited.label }));
      onOpenChange(false);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに入力も理由も見られなくなる
        if (!form.state.isSubmitting) {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="wrap-anywhere">
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            // onSubmit は欄に誤りがあると呼ばれない。前の失敗の案内が残らないように、ここで消す
            setSubmitError(undefined);
            setConflicts(undefined);
            incompleteRef.current = [
              ...event.currentTarget.querySelectorAll("input"),
            ].some(({ validity }) => validity.badInput);
            // 前に見つかった誤りが残っていると、直しても送れない。欄を出していなければ、状態もない
            if (form.getFieldMeta("default")) {
              form.setFieldMeta("default", (fieldMeta) => ({
                ...fieldMeta,
                errorMap: { ...fieldMeta.errorMap, onSubmit: undefined },
              }));
            }
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{text.edit.title}</DialogTitle>
            <DialogDescription>
              {formatMessage(text.edit.fixed, {
                id: original.id,
                type: text.types[original.type],
              })}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <form.AppField name="label">
              {(field) => (
                <field.TextField
                  label={text.columns.label}
                  description={text.edit.labelHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
            <form.AppField name="description">
              {(field) => (
                <field.TextareaField
                  label={text.edit.description}
                  description={text.edit.descriptionHint}
                />
              )}
            </form.AppField>
            <FieldSettings
              form={form}
              type={original.type}
              optionsHint={text.edit.optionsHint}
            />
            <RequiredSettings
              form={form}
              type={original.type}
              original={original}
            />
          </FieldGroup>
          <FieldError>{submitError}</FieldError>
          {conflicts && (
            <ConflictList
              conflicts={conflicts}
              renderContentLink={renderContentLink}
            />
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {text.cancel}
            </DialogClose>
            <form.AppForm>
              <form.SubmitButton>{text.edit.submit}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
