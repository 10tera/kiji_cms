import { fieldTypes, maxFields } from "@kiji/core";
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
import {
  defaultNames,
  hasIncompleteInput,
  incompleteDefaultErrors,
  lacksTimeZone,
} from "./default-input";
import { buildField, emptyFieldDraft, fieldDraftErrors } from "./field-draft";
import { FieldSettings } from "./FieldSettings";
import { messages } from "./messages";
import { rejectedConflicts } from "./rejection";
import { RequiredSettings } from "./RequiredSettings";
import type { RenderWithTimeZone, TimeZoneState } from "./time-zone";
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
  /** 日時の既定値の入力に使う。種類は開いたあとで選ぶので、いつも取り始めておく */
  renderWithTimeZone: RenderWithTimeZone;
}

/** フィールドを最後に足すダイアログ。使う側は、開くたびに key を変えて新しく始める */
export function AddFieldDialog({
  renderWithTimeZone,
  ...props
}: AddFieldDialogProps) {
  return renderWithTimeZone((timeZone) => (
    <AddFieldForm {...props} timeZone={timeZone} />
  ));
}

function AddFieldForm({
  collection,
  collectionId,
  open,
  onOpenChange,
  onSave,
  timeZone,
}: Omit<AddFieldDialogProps, "renderWithTimeZone"> & {
  timeZone: TimeZoneState;
}) {
  const text = useMessages(messages);
  /** 欄に結び付かない失敗（同時の更新、通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  /** タイムゾーンを読めていないために、追加を止めたか */
  const [waitsForTimeZone, setWaitsForTimeZone] = useState(false);
  /** 既定値の日付や日時が途中までか */
  const incompleteRef = useRef(false);
  const form = useAppForm({
    defaultValues: emptyFieldDraft,
    validators: {
      onChange: ({ value }) => {
        const fields = fieldDraftErrors(value, collection);
        return fields && { fields };
      },
      onSubmit: ({ value }) =>
        value.required && incompleteRef.current
          ? { fields: incompleteDefaultErrors(value) }
          : undefined,
    },
    onSubmit: async ({ value }) => {
      if (collection.fields.length >= maxFields) {
        setSubmitError(formatMessage(text.add.tooMany, { max: maxFields }));
        return;
      }
      if (lacksTimeZone(value, undefined, timeZone)) {
        setWaitsForTimeZone(true);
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
        const rejected = rejectedConflicts(error);
        if (rejected) {
          // まだないフィールドの値は記事の側で入れられないので、記事の一覧ではなく、足し方を伝える
          setSubmitError(
            formatMessage(
              field.type === "image"
                ? text.add.imageRejected
                : text.add.requiredRejected,
              { count: rejected.contentCount },
            ),
          );
          return;
        }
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
            setWaitsForTimeZone(false);
            incompleteRef.current = hasIncompleteInput(event.currentTarget);
            // 前に見つかった誤りが残っていると、直しても送れない。欄を出していなければ、状態もない
            for (const name of defaultNames) {
              if (form.getFieldMeta(name)) {
                form.setFieldMeta(name, (fieldMeta) => ({
                  ...fieldMeta,
                  errorMap: { ...fieldMeta.errorMap, onSubmit: undefined },
                }));
              }
            }
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{text.add.title}</DialogTitle>
            <DialogDescription>{text.add.fixed}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <form.AppField
              name="type"
              listeners={{
                // 前の種類の既定値は、別の種類では意味が変わる（「abc」が真偽値のオフになるなど）ので、引き継がない
                onChange: () => {
                  for (const name of defaultNames) {
                    form.resetField(name);
                  }
                },
              }}
            >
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
                  <FieldSettings
                    form={form}
                    type={type}
                    optionsHint={text.add.optionsHint}
                  />
                  <RequiredSettings
                    form={form}
                    type={type}
                    original={undefined}
                    timeZone={timeZone}
                  />
                </>
              )}
            </form.Subscribe>
          </FieldGroup>
          <FieldError>{submitError}</FieldError>
          {waitsForTimeZone && timeZone.status !== "ready" && (
            <FieldError>{text.add.timeZoneNotReady}</FieldError>
          )}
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
