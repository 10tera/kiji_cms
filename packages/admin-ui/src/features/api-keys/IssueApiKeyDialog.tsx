import { type NewApiKey, newApiKeySchema } from "@kiji/core";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import * as v from "valibot";
import type { IssuedApiKey } from "@/data/api-keys";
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
import { FieldError } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { messages } from "./messages";

const validateName = fieldValidator(newApiKeySchema.entries.name);

interface IssueApiKeyDialogProps {
  /** 発行する。失敗したら例外を投げる */
  onIssue: (input: NewApiKey) => Promise<IssuedApiKey>;
  /** 値を見せ始めたら true、閉じたら false で呼ぶ。見せている間に画面を離れると値を失うので、使う側が引き止める */
  onKeyShownChange: (shown: boolean) => void;
  /**
   * 発行を始めてから、画面を離れると答えたか。答えてから画面が消えるまでの間に発行できても、値は見せない。
   * 値を見せている間に、答えないまま画面が消えたら（発行の前に始めた移動が終わったなど）、値を失ったことを伝える
   */
  isLeaving: () => boolean;
  /** 発行できたのに、画面を離れたために値を見せられなかったときに呼ぶ */
  onKeyLost: () => void;
}

/** API キーを発行し、値を一度だけ見せるダイアログと、それを開くボタン */
export function IssueApiKeyDialog({
  onIssue,
  onKeyShownChange,
  isLeaving,
  onKeyLost,
}: IssueApiKeyDialogProps) {
  const text = useMessages(messages);
  const [open, setOpen] = useState(false);
  const [issued, setIssued] = useState<IssuedApiKey>();
  const [submitError, setSubmitError] = useState<string>();
  /** 値を見せているキーの名前。描き直しを待たずに分かるように、issued とは別に持つ */
  const shownNameRef = useRef<string>(undefined);
  const mountedRef = useRef(false);
  const loseKey = (name: string) => {
    notifyAfterLeaving(text.issue.issuedAfterLeaving, name);
    onKeyLost();
  };
  const handleUnmount = useEffectEvent(() => {
    mountedRef.current = false;
    if (shownNameRef.current !== undefined && !isLeaving()) {
      loseKey(shownNameRef.current);
    }
  });
  useEffect(() => {
    mountedRef.current = true;
    return () => handleUnmount();
  }, []);
  const form = useAppForm({
    defaultValues: { name: "" },
    onSubmit: async ({ value }) => {
      setSubmitError(undefined);
      // 前後の空白を取る変換は欄の値に反映されないので、ここで通す（shared/ui/form.tsx の注意）
      const input = v.parse(newApiKeySchema, value);
      try {
        const result = await onIssue(input);
        if (mountedRef.current && !isLeaving()) {
          shownNameRef.current = input.name;
          setIssued(result);
          onKeyShownChange(true);
        } else {
          loseKey(input.name);
        }
      } catch (error) {
        const refused = error instanceof ApiError && error.status < 500;
        if (!refused && (!mountedRef.current || isLeaving())) {
          notifyAfterLeaving(text.issue.unknownAfterLeaving, input.name);
          return;
        }
        setSubmitError(
          refused
            ? errorMessage(error)
            : formatMessage(text.issue.unknownResult, { name: input.name }),
        );
      }
    },
  });

  const handleOpenChange = (next: boolean) => {
    // 値を見せている間は、Esc や外側のクリックでうっかり閉じて値を失わないように、専用のボタンでだけ閉じる
    if (form.state.isSubmitting || shownNameRef.current !== undefined) {
      return;
    }
    if (next) {
      form.reset();
      setSubmitError(undefined);
      // 閉じる動きの途中で開き直しても、前の値を見せない
      setIssued(undefined);
    }
    setOpen(next);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(next) => {
        // 閉じる動きの間に発行の欄へ戻って見えないように、終わってから値を消す
        if (!next) {
          setIssued(undefined);
        }
      }}
    >
      <DialogTrigger render={<Button />}>{text.issue.open}</DialogTrigger>
      <DialogContent showCloseButton={!issued}>
        {issued ? (
          <IssuedKey
            issued={issued}
            onClose={() => {
              shownNameRef.current = undefined;
              onKeyShownChange(false);
              setOpen(false);
            }}
          />
        ) : (
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            <DialogHeader>
              <DialogTitle>{text.issue.title}</DialogTitle>
              <DialogDescription>{text.issue.description}</DialogDescription>
            </DialogHeader>
            <form.AppField name="name" validators={{ onChange: validateName }}>
              {(field) => (
                <field.TextField
                  label={text.columns.name}
                  description={text.issue.nameHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
            <FieldError className="wrap-anywhere">{submitError}</FieldError>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>
                {text.cancel}
              </DialogClose>
              <form.AppForm>
                <form.SubmitButton>{text.issue.submit}</form.SubmitButton>
              </form.AppForm>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** 黙っていると、値の分からない有効なキーが残る。読み終える前に消えないように、閉じるまで出しておく */
function notifyAfterLeaving(template: string, name: string) {
  toast.error(formatMessage(template, { name }), {
    duration: Number.POSITIVE_INFINITY,
    closeButton: true,
  });
}

function IssuedKey({
  issued: { name, key },
  onClose,
}: {
  issued: IssuedApiKey;
  onClose: () => void;
}) {
  const text = useMessages(messages);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const keyRef = useRef<HTMLElement>(null);
  const [copyResult, setCopyResult] = useState<"copied" | "failed">();
  useEffect(() => {
    // 押したボタンが消えるので、フォーカスを移し、発行できたことを読み上げで伝える
    titleRef.current?.focus();
  }, []);

  const copy = async () => {
    setCopyResult(undefined);
    try {
      await navigator.clipboard.writeText(key);
      setCopyResult("copied");
    } catch {
      // キーボードだけでもコピーできるように、選んだ状態にしておく
      if (keyRef.current) {
        window.getSelection()?.selectAllChildren(keyRef.current);
      }
      setCopyResult("failed");
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
          {text.issued.title}
        </DialogTitle>
        <DialogDescription>{text.issued.description}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <p className="font-medium wrap-anywhere">
          {formatMessage(text.issued.keyLabel, { name })}
        </p>
        {/* 途中で切れた値を手で写さないように、折り返して全体を見せる */}
        <code
          ref={keyRef}
          className="rounded-lg border border-input bg-muted/50 px-2.5 py-2 font-mono break-all select-all"
        >
          {key}
        </code>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => void copy()}>
            {text.issued.copy}
          </Button>
          <output>{copyResult === "copied" && text.issued.copied}</output>
        </div>
        <FieldError>
          {copyResult === "failed" && text.issued.copyFailed}
        </FieldError>
      </div>
      <DialogFooter>
        <Button onClick={onClose}>{text.issued.close}</Button>
      </DialogFooter>
    </>
  );
}
