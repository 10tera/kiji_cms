import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/shared/lib/error-message";
import { messagesFor, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { LoadingMessage } from "@/shared/ui/loading-message";
import { parseMaxMediaSize, toMegabytesText } from "./max-media-size";
import { messages } from "./messages";

interface SettingsScreenProps {
  /** 画面を開いたときの、画像 1 枚の上限（バイト）。取れていなければ undefined（読み込み中か、取得に失敗した） */
  maxMediaSize: number | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** 保存する。失敗したら例外を投げる */
  onSave: (changes: { maxMediaSize: number }) => Promise<unknown>;
}

/** CMS 全体の設定の画面。取得そのものはルートで行う */
export function SettingsScreen({
  maxMediaSize,
  error,
  onRetry,
  onSave,
}: SettingsScreenProps) {
  const text = useMessages(messages);
  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-bold">{text.title}</h1>
      {maxMediaSize !== undefined ? (
        <SettingsForm maxMediaSize={maxMediaSize} onSave={onSave} />
      ) : error ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{errorMessage(error)}</p>
          <Button variant="outline" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : (
        <LoadingMessage />
      )}
    </div>
  );
}

function validateMaxMediaSize({ value }: { value: string }) {
  return parseMaxMediaSize(value) === undefined
    ? messagesFor(messages).maxMediaSize.invalid
    : undefined;
}

function SettingsForm({
  maxMediaSize,
  onSave,
}: Pick<SettingsScreenProps, "onSave"> & { maxMediaSize: number }) {
  const text = useMessages(messages);
  const [submitError, setSubmitError] = useState<string>();
  /** 最後に読んだか保存した値。保存に失敗したら、実は保存されていることもあるので undefined にする */
  const savedRef = useRef<number | undefined>(maxMediaSize);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const form = useAppForm({
    defaultValues: { maxMediaSize: toMegabytesText(maxMediaSize) },
    onSubmit: async ({ value }) => {
      const next = parseMaxMediaSize(value.maxMediaSize);
      if (next === undefined) {
        return;
      }
      setSubmitError(undefined);
      // 変えていない値を送ると、開いたあとにほかの人が変えた値を、古い値に戻してしまう
      if (next === savedRef.current) {
        toast.info(text.unchanged);
        return;
      }
      try {
        await onSave({ maxMediaSize: next });
      } catch (error) {
        savedRef.current = undefined;
        if (mountedRef.current) {
          setSubmitError(errorMessage(error));
        } else {
          // 黙っていると、保存できたものと思われてしまう。読み終える前に消えないように、閉じるまで出しておく
          toast.error(text.failedAfterLeaving, {
            duration: Number.POSITIVE_INFINITY,
            closeButton: true,
          });
        }
        return;
      }
      savedRef.current = next;
      toast.success(text.saved);
    },
  });

  return (
    <form
      className="grid max-w-xl justify-items-start gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name="maxMediaSize"
        validators={{ onChange: validateMaxMediaSize }}
      >
        {(field) => (
          <field.TextField
            label={text.maxMediaSize.label}
            description={text.maxMediaSize.hint}
            inputMode="numeric"
            autoComplete="off"
          />
        )}
      </form.AppField>
      <FieldError>{submitError}</FieldError>
      <form.AppForm>
        <form.SubmitButton>{text.submit}</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
