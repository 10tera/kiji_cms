import type { ImageValue } from "@kiji/core";
import { useId, useRef } from "react";
import { mediaFileUrl } from "@/data/media";
import type { FieldErrorView } from "@/shared/lib/field-error";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { messages } from "./messages";

interface ImageFieldProps {
  label: string;
  description: string;
  /** 選んでいなければ null */
  value: ImageValue | null;
  onChange: (value: ImageValue | null) => void;
  /** 画像を選ぶダイアログを開く */
  onPick: () => void;
  error: FieldErrorView;
}

/** 画像 1 枚と、その代替テキストの欄 */
export function ImageField({
  label,
  description,
  value,
  onChange,
  onPick,
  error,
}: ImageFieldProps) {
  const text = useMessages(messages).image;
  const id = useId();
  const pickRef = useRef<HTMLButtonElement>(null);
  const describedBy =
    [description && `${id}-description`, error.invalid && `${id}-error`]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <Field
      aria-labelledby={`${id}-label`}
      data-invalid={error.invalid || undefined}
    >
      <FieldTitle id={`${id}-label`}>{label}</FieldTitle>
      {value && (
        <img
          src={mediaFileUrl(value.mediaId)}
          alt={value.alt || text.preview}
          className="h-40 max-w-full self-start rounded-md bg-muted object-contain"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          ref={pickRef}
          variant="outline"
          aria-label={formatMessage(
            value ? text.changeLabel : text.selectLabel,
            { label },
          )}
          aria-describedby={describedBy}
          aria-haspopup="dialog"
          onClick={onPick}
        >
          {value ? text.change : text.select}
        </Button>
        {value && (
          <Button
            variant="outline"
            aria-label={formatMessage(text.removeLabel, { label })}
            onClick={() => {
              onChange(null);
              // 押したボタンは消えるので、フォーカスを残るボタンに移す
              pickRef.current?.focus();
            }}
          >
            {text.remove}
          </Button>
        )}
      </div>
      {description && (
        <FieldDescription id={`${id}-description`}>
          {description}
        </FieldDescription>
      )}
      <FieldError id={`${id}-error`} errors={error.errors} />
      {value && (
        <Field>
          <FieldLabel htmlFor={`${id}-alt`}>{text.alt}</FieldLabel>
          <Input
            id={`${id}-alt`}
            value={value.alt}
            autoComplete="off"
            aria-describedby={`${id}-alt-hint`}
            onChange={(event) =>
              onChange({ ...value, alt: event.target.value })
            }
          />
          <FieldDescription id={`${id}-alt-hint`}>
            {text.altHint}
          </FieldDescription>
        </Field>
      )}
    </Field>
  );
}
