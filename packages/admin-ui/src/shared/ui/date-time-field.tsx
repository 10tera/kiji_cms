import { useId } from "react";
import type { FieldErrorView } from "@/shared/lib/field-error";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import {
  type LocalDateTime,
  repeatedTimes,
} from "@/shared/lib/local-date-time";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { messages } from "./messages";

interface DateTimeFieldProps {
  /** 入力欄の名前。途中まで打った欄を、フォームの側で見つけるのに使う */
  name: string;
  label: string;
  description: string;
  timeZone: string;
  value: LocalDateTime;
  onChange: (value: LocalDateTime) => void;
  onBlur: () => void;
  error: FieldErrorView;
}

/**
 * CMS のタイムゾーンで入力する、分までの日時の欄。2 回ある時刻を入れたときだけ、どちらかを選ばせる。
 * 途中まで打った入力の扱いは、日付の欄（shared/ui/form.tsx の DateField）と同じ
 */
export function DateTimeField({
  name,
  label,
  description,
  timeZone,
  value,
  onChange,
  onBlur,
  error,
}: DateTimeFieldProps) {
  const text = useMessages(messages).dateTime;
  const id = useId();
  const errorId = error.invalid ? `${id}-error` : undefined;
  const times = repeatedTimes(value.local, timeZone);
  return (
    <Field data-invalid={error.invalid || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        name={name}
        type="datetime-local"
        // 年を 4 桁までにする（指定がないと 6 桁まで打てる）
        max="9999-12-31T23:59"
        value={value.local}
        aria-invalid={error.invalid || undefined}
        aria-describedby={[`${id}-description`, errorId]
          .filter(Boolean)
          .join(" ")}
        onBlur={onBlur}
        // 前の時刻で選んだものを、別の時刻に引き継がない
        onChange={(event) =>
          onChange({ local: event.target.value, occurrence: null })
        }
      />
      {times.length > 0 && (
        <div className="grid gap-2 text-sm">
          <p id={`${id}-repeated`}>{text.repeated}</p>
          <RadioGroup
            aria-labelledby={`${id}-repeated`}
            aria-describedby={errorId}
            value={value.occurrence}
            onValueChange={(occurrence) => onChange({ ...value, occurrence })}
          >
            {times.map(({ occurrence, offset }) => (
              <Label key={occurrence}>
                <RadioGroupItem
                  value={occurrence}
                  aria-invalid={error.invalid || undefined}
                />
                {formatMessage(text[occurrence], { offset })}
              </Label>
            ))}
          </RadioGroup>
        </div>
      )}
      <FieldDescription id={`${id}-description`}>
        {description}
      </FieldDescription>
      <FieldError id={errorId} errors={error.errors} />
    </Field>
  );
}
