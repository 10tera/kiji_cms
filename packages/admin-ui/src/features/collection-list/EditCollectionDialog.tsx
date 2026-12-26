import { useState } from "react";
import { toast } from "sonner";
import type { CollectionSummary } from "@/data/collections";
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
import { collectionChanges } from "./collection-changes";
import { validateLabel, validateName } from "./collection-validators";
import { messages } from "./messages";
import type { UpdateCollectionInput } from "./use-update-collection";

interface EditCollectionDialogProps {
  /**
   * 編集を始めたときのコレクション。欄の初期値になる（使う側は、開くたびに key を変えて新しく始める）。開いている間に一覧が取り直されても、差し替えずに渡す
   * （版だけが新しくなると、ほかの人の更新に気づかずに上書きしてしまう）
   */
  collection: CollectionSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 保存する。失敗したら例外を投げる */
  onUpdate: (input: UpdateCollectionInput) => Promise<unknown>;
}

/** コレクションの表示名と名前を変えるダイアログ */
export function EditCollectionDialog({
  collection,
  open,
  onOpenChange,
  onUpdate,
}: EditCollectionDialogProps) {
  const [saving, setSaving] = useState(false);

  const save = async (input: UpdateCollectionInput) => {
    setSaving(true);
    try {
      await onUpdate(input);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに入力も理由も見られなくなる
        if (!saving) {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent>
        <EditCollectionForm
          collection={collection}
          onSave={save}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditCollectionForm({
  collection,
  onSave,
  onClose,
}: {
  collection: CollectionSummary;
  onSave: EditCollectionDialogProps["onUpdate"];
  onClose: () => void;
}) {
  const text = useMessages(messages);
  /** 欄に結び付かない失敗（同時の更新、通信の失敗など） */
  const [submitError, setSubmitError] = useState<string>();
  const form = useAppForm({
    defaultValues: { label: collection.label, name: collection.name },
    onSubmit: async ({ value, formApi }) => {
      setSubmitError(undefined);
      const changes = collectionChanges(collection, value);
      if (!changes) {
        onClose();
        return;
      }
      try {
        await onSave({ name: collection.name, changes });
      } catch (error) {
        const code = error instanceof ApiError ? error.code : undefined;
        if (code === "name_taken") {
          // 名前を直すと消えるように、欄の送信のエラーとして入れる
          formApi.setFieldMeta("name", (meta) => ({
            ...meta,
            errorMap: { ...meta.errorMap, onSubmit: errorMessage(error) },
          }));
        } else {
          setSubmitError(
            code === "version_conflict"
              ? text.edit.versionConflict
              : code === "not_found"
                ? text.edit.notFound
                : errorMessage(error),
          );
        }
        return;
      }
      toast.success(
        formatMessage(text.edit.saved, {
          label: changes.label ?? collection.label,
        }),
      );
      onClose();
    },
  });

  return (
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
          {formatMessage(text.edit.kind, {
            kind: text.kinds[collection.kind],
          })}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <form.AppField name="label" validators={{ onChange: validateLabel }}>
          {(field) => (
            <field.TextField
              label={text.columns.label}
              description={text.fields.labelHint}
              autoComplete="off"
            />
          )}
        </form.AppField>
        <div>
          <form.AppField name="name" validators={{ onChange: validateName }}>
            {(field) => (
              <field.TextField
                label={text.columns.name}
                description={text.fields.nameHint}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            )}
          </form.AppField>
          {/* 出たときに読み上げられるように、入れ物は最初から置いておく */}
          <output>
            <form.Subscribe selector={(state) => state.values.name}>
              {(name) =>
                name !== collection.name &&
                validateName({ value: name }) === undefined && (
                  <span className="mt-3 block rounded-lg border border-border bg-muted p-3 break-words">
                    {formatMessage(text.edit.nameChanged, {
                      before: collection.name,
                      after: name,
                    })}
                  </span>
                )
              }
            </form.Subscribe>
          </output>
        </div>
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
  );
}
