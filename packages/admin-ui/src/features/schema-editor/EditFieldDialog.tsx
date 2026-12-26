import { fieldDescriptionSchema, labelSchema } from "@kiji/core";
import { useId, useState } from "react";
import { toast } from "sonner";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { fieldValidator } from "@/shared/lib/field-validator";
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
import { editField } from "./field-edits";
import { messages } from "./messages";
import { optionsError, parseOptions } from "./select-options";
import type { SaveFieldsInput } from "./use-save-fields";

const validateLabel = fieldValidator(labelSchema);
const validateDescription = fieldValidator(fieldDescriptionSchema);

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
}

/** フィールドの表示名と説明文を変え、セレクトの選択肢を足すダイアログ。ID と種類は変えられないので、見せるだけにする（ADR 0011 の論点 2） */
export function EditFieldDialog({
  collection,
  field: original,
  open,
  onOpenChange,
  onSave,
}: EditFieldDialogProps) {
  const text = useMessages(messages);
  const optionsId = useId();
  /** 欄に結び付かない失敗（同時の更新、通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  const form = useAppForm({
    defaultValues: {
      label: original.label,
      description: original.description,
      newOptions: "",
    },
    onSubmit: async ({ value }) => {
      setSubmitError(undefined);
      const fields = editField(collection.fields, original.id, value);
      if (!fields) {
        onOpenChange(false);
        return;
      }
      const { id, name, version } = collection;
      try {
        await onSave({ id, name, version, fields });
      } catch (error) {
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
      toast.success(
        formatMessage(text.edit.saved, { label: value.label.trim() }),
      );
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
            <form.AppField
              name="label"
              validators={{ onChange: validateLabel }}
            >
              {(field) => (
                <field.TextField
                  label={text.columns.label}
                  description={text.edit.labelHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
            <form.AppField
              name="description"
              validators={{ onChange: validateDescription }}
            >
              {(field) => (
                <field.TextareaField
                  label={text.edit.description}
                  description={text.edit.descriptionHint}
                />
              )}
            </form.AppField>
            {original.type === "select" && (
              <>
                <div className="grid gap-2 text-sm">
                  <p id={optionsId} className="font-medium">
                    {text.edit.options}
                  </p>
                  <ul aria-labelledby={optionsId} className="list-disc pl-5">
                    {original.options.map((option) => (
                      <li key={option}>{option}</li>
                    ))}
                  </ul>
                </div>
                <form.AppField
                  name="newOptions"
                  validators={{
                    // 今ある選択肢との重複と、合わせた数の上限も確かめる
                    onChange: ({ value }) =>
                      optionsError([
                        ...original.options,
                        ...parseOptions(value),
                      ]),
                  }}
                >
                  {(field) => (
                    <field.TextareaField
                      label={text.edit.newOptions}
                      description={text.edit.newOptionsHint}
                    />
                  )}
                </form.AppField>
              </>
            )}
          </FieldGroup>
          <FieldError>{submitError}</FieldError>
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
