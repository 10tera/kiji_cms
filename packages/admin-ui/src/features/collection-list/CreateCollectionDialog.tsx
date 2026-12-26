import {
  type CollectionKind,
  collectionKinds,
  type NewCollection,
  newCollectionSchema,
} from "@kiji/core";
import { useState } from "react";
import { toast } from "sonner";
import * as v from "valibot";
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
  DialogTrigger,
} from "@/shared/ui/dialog";
import { FieldError, FieldGroup } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { messages } from "./messages";

const defaultValues: { label: string; name: string; kind: CollectionKind } = {
  label: "",
  name: "",
  kind: "list",
};

interface CreateCollectionDialogProps {
  /** 作る。失敗したら例外を投げる */
  onCreate: (input: NewCollection) => Promise<void>;
}

/** コレクションを作るダイアログと、それを開くボタン */
export function CreateCollectionDialog({
  onCreate,
}: CreateCollectionDialogProps) {
  const text = useMessages(messages);
  const [open, setOpen] = useState(false);
  /** 欄に結び付かない失敗（通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  const form = useAppForm({
    defaultValues,
    onSubmit: async ({ value, formApi }) => {
      setSubmitError(undefined);
      // 前後の空白を取るなどのスキーマの変換は欄の値に反映されないので、ここで通す（shared/ui/form.tsx の注意）
      const input = v.parse(newCollectionSchema, { ...value, fields: [] });
      try {
        await onCreate(input);
      } catch (error) {
        const message = errorMessage(error);
        if (error instanceof ApiError && error.code === "name_taken") {
          // 名前を直すと消えるように、欄の送信のエラーとして入れる
          formApi.setFieldMeta("name", (meta) => ({
            ...meta,
            errorMap: { ...meta.errorMap, onSubmit: message },
          }));
        } else {
          setSubmitError(message);
        }
        return;
      }
      toast.success(formatMessage(text.create.created, { label: input.label }));
      setOpen(false);
    },
  });

  const handleOpenChange = (next: boolean) => {
    // 送っている途中で閉じると、失敗したときに入力も理由も見られなくなる
    if (form.state.isSubmitting) {
      return;
    }
    if (next) {
      form.reset();
      setSubmitError(undefined);
    }
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>{text.create.open}</DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{text.create.title}</DialogTitle>
            <DialogDescription>{text.create.description}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <form.AppField
              name="label"
              validators={{
                onChange: fieldValidator(newCollectionSchema.entries.label),
              }}
            >
              {(field) => (
                <field.TextField
                  label={text.columns.label}
                  description={text.create.labelHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
            <form.AppField
              name="name"
              validators={{
                onChange: fieldValidator(newCollectionSchema.entries.name, {
                  regex: text.create.namePattern,
                  // 名前の規則のうち、check を使うのは予約語だけ
                  check: text.create.nameReserved,
                }),
              }}
            >
              {(field) => (
                <field.TextField
                  label={text.columns.name}
                  description={text.create.nameHint}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              )}
            </form.AppField>
            <form.AppField name="kind">
              {(field) => (
                <field.SelectField
                  label={text.columns.kind}
                  description={text.create.kindHint}
                  options={collectionKinds.map((kind) => ({
                    value: kind,
                    label: text.kinds[kind],
                  }))}
                />
              )}
            </form.AppField>
          </FieldGroup>
          <FieldError>{submitError}</FieldError>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {text.create.cancel}
            </DialogClose>
            <form.AppForm>
              <form.SubmitButton>{text.create.submit}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
