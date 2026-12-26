import { fieldTypes, maxFields } from "@kiji/core";
import { useState } from "react";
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
import { buildField, emptyFieldDraft, fieldDraftErrors } from "./field-draft";
import { messages } from "./messages";
import type { SaveFieldsInput } from "./use-save-fields";

interface AddFieldDialogProps {
  /**
   * 今のコレクション。編集と違い、開いている間に取り直されたら新しいものを渡す（最後に足すだけで、ほかの人の変更を
   * 上書きしないので、競合しても入力を残したままやり直せる）
   */
  collection: CollectionDetail;
  /** 開いたときのコレクションの ID。同じ名前の別のコレクションに変わっていても、そちらには足さない */
  collectionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 保存する。失敗したら例外を投げる */
  onSave: (input: SaveFieldsInput) => Promise<unknown>;
}

/** フィールドを最後に足すダイアログ。使う側は、開くたびに key を変えて新しく始める */
export function AddFieldDialog({
  collection,
  collectionId,
  open,
  onOpenChange,
  onSave,
}: AddFieldDialogProps) {
  const text = useMessages(messages);
  /** 欄に結び付かない失敗（同時の更新、通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  const form = useAppForm({
    defaultValues: emptyFieldDraft,
    validators: {
      onChange: ({ value }) => {
        const fields = fieldDraftErrors(value, collection);
        return fields && { fields };
      },
    },
    onSubmit: async ({ value }) => {
      if (collection.fields.length >= maxFields) {
        setSubmitError(formatMessage(text.add.tooMany, { max: maxFields }));
        return;
      }
      const field = buildField(value);
      try {
        await onSave({
          id: collectionId,
          name: collection.name,
          version: collection.version,
          fields: [...collection.fields, field],
        });
      } catch (error) {
        const code = error instanceof ApiError ? error.code : undefined;
        setSubmitError(
          code === "version_conflict"
            ? text.add.versionConflict
            : code === "not_found"
              ? text.notFound
              : errorMessage(error),
        );
        return;
      }
      toast.success(formatMessage(text.add.added, { label: field.label }));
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
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{text.add.title}</DialogTitle>
            <DialogDescription>{text.add.fixed}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <form.AppField name="type">
              {(field) => (
                <field.SelectField
                  label={text.columns.type}
                  options={fieldTypes.map((type) => ({
                    value: type,
                    label: text.types[type],
                  }))}
                />
              )}
            </form.AppField>
            <form.AppField name="label">
              {(field) => (
                <field.TextField
                  label={text.columns.label}
                  description={text.edit.labelHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
            <form.AppField name="id">
              {(field) => (
                <field.TextField
                  label={text.columns.id}
                  description={text.add.idHint}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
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
            <form.Subscribe selector={(state) => state.values.type}>
              {(type) => (
                <>
                  {(type === "text" || type === "textarea") && (
                    <form.AppField name="maxLength">
                      {(field) => (
                        <field.TextField
                          label={text.add.maxLength}
                          description={text.add.limitHint}
                          inputMode="numeric"
                          autoComplete="off"
                        />
                      )}
                    </form.AppField>
                  )}
                  {type === "number" && (
                    <>
                      <form.AppField name="integer">
                        {(field) => (
                          <field.CheckboxField label={text.add.integer} />
                        )}
                      </form.AppField>
                      <form.AppField name="min">
                        {(field) => (
                          <field.TextField
                            label={text.add.min}
                            description={text.add.limitHint}
                            autoComplete="off"
                          />
                        )}
                      </form.AppField>
                      <form.AppField name="max">
                        {(field) => (
                          <field.TextField
                            label={text.add.max}
                            description={text.add.limitHint}
                            autoComplete="off"
                          />
                        )}
                      </form.AppField>
                    </>
                  )}
                  {type === "select" && (
                    <form.AppField name="options">
                      {(field) => (
                        <field.TextareaField
                          label={text.add.options}
                          description={text.add.optionsHint}
                        />
                      )}
                    </form.AppField>
                  )}
                  {type === "boolean" && (
                    <form.AppField name="default">
                      {(field) => (
                        <field.CheckboxField label={text.add.default} />
                      )}
                    </form.AppField>
                  )}
                </>
              )}
            </form.Subscribe>
          </FieldGroup>
          <FieldError>{submitError}</FieldError>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {text.cancel}
            </DialogClose>
            <form.AppForm>
              <form.SubmitButton>{text.add.submit}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
