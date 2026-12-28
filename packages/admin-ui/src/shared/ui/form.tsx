import {
  createFormHook,
  createFormHookContexts,
  useStore,
} from "@tanstack/react-form";
import { type ComponentProps, useId } from "react";
import { fieldErrorView } from "@/shared/lib/field-error";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";

// 管理画面のフォームの共通部品。TanStack Form の createFormHook で、欄の部品をフォームに結び付ける。
// 使う側は useAppForm にスキーマ（Valibot。Standard Schema としてそのまま渡せる）を validators で渡し、
// <form.AppField name="title">{(field) => <field.TextField label="タイトル" />}</form.AppField> のように書く。
// ラベル・説明・エラーの表示と、それらを入力欄に結ぶ属性（htmlFor・aria-describedby・aria-invalid）はここでそろえる
//
// 使うときの注意
// - validators に渡したスキーマは、エラーを出すためだけに使われる。trim や型の変換（v.transform など）の結果は
//   onSubmit の value に反映されない（TanStack Form は Standard Schema の issue だけを読み、変換後の値を捨てる）。
//   変換した値を送るときは、onSubmit の中で v.parse(schema, value) を通す
// - スキーマの issue は path で欄に振り分けられる。オブジェクト全体に付けた検証（v.check など）の issue は
//   どの欄にも出ないので、v.forward で欄に向ける
// - TextField・TextareaField・DateField・SelectField は値が string の欄にだけ使う（型の上では欄の値の型を確かめられない）。
//   真偽値の欄には CheckboxField を使う。ほかの型の欄は、専用の部品を足す
const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

interface FieldFrameProps {
  label: string;
  description?: string;
}

/** 欄の id と、説明・エラーの id と、入力欄に付ける属性をまとめて作る */
function useFieldFrame(description: string | undefined) {
  const field = useFieldContext<string>();
  const id = useId();
  const { invalid, errors } = fieldErrorView(field.state.meta);
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = invalid ? `${id}-error` : undefined;
  const describedBy =
    [descriptionId, errorId].filter(Boolean).join(" ") || undefined;
  return {
    field,
    id,
    invalid,
    errors,
    descriptionId,
    errorId,
    controlProps: {
      id,
      name: field.name,
      value: field.state.value,
      onBlur: field.handleBlur,
      "aria-invalid": invalid || undefined,
      "aria-describedby": describedBy,
    },
  };
}

type FrameProps = ReturnType<typeof useFieldFrame> &
  FieldFrameProps & { children: React.ReactNode };

function FieldFrame({
  id,
  label,
  description,
  invalid,
  errors,
  descriptionId,
  errorId,
  children,
}: FrameProps) {
  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {description && (
        <FieldDescription id={descriptionId}>{description}</FieldDescription>
      )}
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}

// 値・名前・イベントは欄の状態から渡すので、使う側からは受け取らない
type ControlProps<T extends React.ElementType> = Omit<
  ComponentProps<T>,
  | "id"
  | "name"
  | "value"
  | "defaultValue"
  | "onChange"
  | "onBlur"
  // 説明とエラーに結ぶ属性は部品が作るので、使う側からは渡せないようにする（渡しても上書きされるため）
  | "aria-describedby"
  | "aria-invalid"
>;

/** 1 行の文字列の欄 */
function TextField({
  label,
  description,
  ...props
}: FieldFrameProps & ControlProps<typeof Input>) {
  const frame = useFieldFrame(description);
  return (
    <FieldFrame {...frame} label={label} description={description}>
      <Input
        {...props}
        {...frame.controlProps}
        onChange={(event) => frame.field.handleChange(event.target.value)}
      />
    </FieldFrame>
  );
}

/**
 * 日付の欄。値は `2026-12-24` の形の文字列で、空なら空文字。
 * 年だけを打ったような途中の入力では、ブラウザは値を空にし、変わったことも知らせない。空と取り違えて
 * 保存しないように、使う側は送る前に入力欄の `validity.badInput` を確かめる
 */
function DateField({ label, description }: FieldFrameProps) {
  const frame = useFieldFrame(description);
  return (
    <FieldFrame {...frame} label={label} description={description}>
      <Input
        type="date"
        // 年を 4 桁までにする（指定がないと 6 桁まで打てる）
        max="9999-12-31"
        {...frame.controlProps}
        onChange={(event) => frame.field.handleChange(event.target.value)}
      />
    </FieldFrame>
  );
}

/** 複数行の文字列の欄 */
function TextareaField({
  label,
  description,
  ...props
}: FieldFrameProps & ControlProps<typeof Textarea>) {
  const frame = useFieldFrame(description);
  return (
    <FieldFrame {...frame} label={label} description={description}>
      <Textarea
        {...props}
        {...frame.controlProps}
        onChange={(event) => frame.field.handleChange(event.target.value)}
      />
    </FieldFrame>
  );
}

interface SelectFieldProps extends FieldFrameProps {
  /** 選択肢。`value` が欄の値になり、`label` を画面に出す */
  options: readonly { readonly value: string; readonly label: string }[];
}

/** 選択肢から 1 つを選ぶ欄 */
function SelectField({ label, description, options }: SelectFieldProps) {
  const frame = useFieldFrame(description);
  // 値と名前はフォームの部品（Select）に、ラベル・説明・エラーに結ぶ属性は、操作するボタン（SelectTrigger）に付ける
  const { name, value, ...triggerProps } = frame.controlProps;
  return (
    <FieldFrame {...frame} label={label} description={description}>
      <Select
        items={options}
        name={name}
        value={value}
        onValueChange={(next) => {
          // 選択を外す操作は置いていないので、null は来ない。同じものを選び直したときも届くが、変更として扱わない
          if (next !== null && next !== value) {
            frame.field.handleChange(next);
          }
        }}
      >
        <SelectTrigger {...triggerProps}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent aria-label={label}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldFrame>
  );
}

/** オン・オフの欄。値が真偽値の欄にだけ使う */
function CheckboxField({ label, description }: FieldFrameProps) {
  const field = useFieldContext<boolean>();
  const id = useId();
  const descriptionId = description ? `${id}-description` : undefined;
  return (
    <Field orientation="horizontal">
      <Checkbox
        id={id}
        name={field.name}
        checked={field.state.value}
        onCheckedChange={(checked) => field.handleChange(checked)}
        onBlur={field.handleBlur}
        aria-describedby={descriptionId}
      />
      {description ? (
        <FieldContent>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <FieldDescription id={descriptionId}>{description}</FieldDescription>
        </FieldContent>
      ) : (
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
      )}
    </Field>
  );
}

/** 送信のボタン。送信中は押せないようにして、二重に送らない */
function SubmitButton(
  props: Omit<ComponentProps<typeof Button>, "type" | "disabled">,
) {
  const form = useFormContext();
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  return <Button {...props} type="submit" disabled={isSubmitting} />;
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    TextareaField,
    DateField,
    SelectField,
    CheckboxField,
  },
  formComponents: { SubmitButton },
});
