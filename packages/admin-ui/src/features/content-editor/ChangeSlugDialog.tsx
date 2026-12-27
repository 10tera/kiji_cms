import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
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
  DialogTrigger,
} from "@/shared/ui/dialog";
import { FieldError } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { messages } from "./messages";
import { validateSlug } from "./validate-slug";

interface ChangeSlugDialogProps {
  /** URL に使うコレクションの名前 */
  collectionName: string;
  /** 今のスラッグ */
  slug: string;
  /** 公開中か。警告の文言が変わる */
  isPublished: boolean;
  /** 開くボタンを押せなくするか */
  disabled: boolean;
  /** スラッグを変える。失敗したら例外を投げる */
  onSubmit: (slug: string) => Promise<void>;
  /** 欄に結び付かない失敗を、画面に出す文言に変える */
  describeError: (error: unknown) => string;
}

/** スラッグを変えるボタンとダイアログ。下書きの保存とは別に、すぐ反映する（ADR 0015 の論点 2） */
export function ChangeSlugDialog({
  disabled,
  onSubmit,
  ...formProps
}: ChangeSlugDialogProps) {
  const text = useMessages(messages);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  /** 閉じる動きの途中で開き直しても、前の入力で始まらないように、開くたびに変える */
  const [openCount, setOpenCount] = useState(0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // 送っている途中で閉じると、失敗したときに入力も理由も見られなくなる
        if (sending) {
          return;
        }
        if (next) {
          setOpenCount((count) => count + 1);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        disabled={disabled}
        render={<Button variant="outline" size="sm" />}
      >
        {text.changeSlug.open}
      </DialogTrigger>
      <DialogContent>
        <ChangeSlugForm
          key={openCount}
          {...formProps}
          onSubmit={async (slug) => {
            setSending(true);
            try {
              await onSubmit(slug);
            } finally {
              setSending(false);
            }
          }}
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ChangeSlugForm({
  collectionName,
  slug,
  isPublished,
  onSubmit,
  describeError,
  onClose,
}: Omit<ChangeSlugDialogProps, "disabled"> & { onClose: () => void }) {
  const text = useMessages(messages);
  // 変え終えて閉じる動きの間に、警告が消えて見えないように、開いたときのスラッグを使い続ける
  const [current] = useState(slug);
  const [submitError, setSubmitError] = useState<string>();
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const form = useAppForm({
    defaultValues: { slug: current },
    onSubmit: async ({ value, formApi }) => {
      // 今と同じスラッグでも送る。ほかの人が変えていて、画面のスラッグが古いことがある
      try {
        await onSubmit(value.slug);
      } catch (error) {
        if (!mountedRef.current) {
          // 黙っていると、変わったものと思われてしまう。読み終える前に消えないように、閉じるまで出しておく
          toast.error(text.changeSlug.failedAfterLeaving, {
            duration: Number.POSITIVE_INFINITY,
            closeButton: true,
          });
        } else if (error instanceof ApiError && error.code === "slug_taken") {
          // スラッグを直すと消えるように、欄の送信のエラーとして入れる
          formApi.setFieldMeta("slug", (meta) => ({
            ...meta,
            errorMap: { ...meta.errorMap, onSubmit: errorMessage(error) },
          }));
        } else {
          setSubmitError(describeError(error));
        }
        return;
      }
      toast.success(text.changeSlug.done);
      onClose();
    },
  });

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // 欄に誤りがあると useAppForm の onSubmit は呼ばれない。前の失敗の案内が残らないように、ここで消す
        setSubmitError(undefined);
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{text.changeSlug.title}</DialogTitle>
        <DialogDescription>{text.changeSlug.description}</DialogDescription>
      </DialogHeader>
      <div>
        <form.AppField name="slug" validators={{ onChange: validateSlug }}>
          {(field) => (
            <field.TextField
              label={text.slug}
              description={text.changeSlug.hint}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          )}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.slug}>
          {(next) => {
            const changed =
              next !== current && validateSlug({ value: next }) === undefined;
            return (
              <div
                className={cn(
                  "grid gap-1 wrap-anywhere",
                  changed &&
                    "mt-3 rounded-lg border border-border bg-muted p-3",
                )}
              >
                {changed && isPublished && (
                  <p>
                    {formatMessage(text.changeSlug.urlChange, {
                      before: `/v1/${collectionName}/${current}`,
                      after: `/v1/${collectionName}/${next}`,
                    })}
                  </p>
                )}
                {/* 出たときに読み上げられるように、入れ物は最初から置いておく。1 文字打つたびに読み直されないように、変わらない文だけを入れる */}
                <output>
                  {changed &&
                    (isPublished
                      ? text.changeSlug.publishedWarning
                      : text.changeSlug.draftWarning)}
                </output>
              </div>
            );
          }}
        </form.Subscribe>
      </div>
      <FieldError>{submitError}</FieldError>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>
          {text.cancel}
        </DialogClose>
        <form.AppForm>
          <form.SubmitButton>{text.changeSlug.submit}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
