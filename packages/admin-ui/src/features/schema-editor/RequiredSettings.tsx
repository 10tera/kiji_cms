import type { Field, FieldType } from "@kiji/core";
import { useMessages } from "@/shared/lib/i18n";
import { FieldDescription } from "@/shared/ui/field";
import { withForm } from "@/shared/ui/form";
import { currentOptions, emptyFieldDraft } from "./field-draft";
import { messages } from "./messages";
import { parseOptions } from "./select-options";

const props: {
  type: FieldType;
  /** 今の定義。まだなければ undefined */
  original: Field | undefined;
} = { type: "text", original: undefined };

/** 必須かどうかと、必須のときの既定値の欄（ADR 0033） */
export const RequiredSettings = withForm({
  defaultValues: emptyFieldDraft,
  props,
  render: function RequiredSettings({ form, type, original }) {
    const text = useMessages(messages).required;
    const wasRequired = original?.required ?? false;
    // 日時は、入力欄ができるまで、画面では必須にできない（ADR 0033 の論点 4）。API で必須にしたものは、任意に戻せる
    if (type === "datetime" && !wasRequired) {
      return <FieldDescription>{text.datetime}</FieldDescription>;
    }
    const hadDefault =
      original !== undefined &&
      "default" in original &&
      original.default !== undefined;
    /** 今の定義から変えると起きること */
    const hint = (required: boolean) => {
      if (!wasRequired) {
        return text.hint;
      }
      const losses = [
        hadDefault && text.defaultLost,
        type === "datetime" && text.datetimeLost,
      ].filter(Boolean);
      return required || losses.length === 0 ? undefined : losses.join(" ");
    };
    return (
      <>
        <form.AppField name="required">
          {(field) => (
            <field.CheckboxField
              label={text.label}
              description={hint(field.state.value)}
            />
          )}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.required}>
          {(required) =>
            required && (
              <DefaultSetting form={form} type={type} original={original} />
            )
          }
        </form.Subscribe>
      </>
    );
  },
});

const DefaultSetting = withForm({
  defaultValues: emptyFieldDraft,
  props,
  render: function DefaultSetting({ form, type, original }) {
    const text = useMessages(messages).required;
    const label = { label: text.default, description: text.defaultHint };
    /** `selected` は今の既定値。選択肢から消えても残す（一覧にないと、部品が値を黙って「なし」に戻してしまう） */
    const defaultOptions = (options: string, selected: string) => [
      { value: "", label: text.noDefault },
      // 打っている途中では、同じ選択肢が並ぶことがある
      ...[
        ...new Set([
          ...parseOptions(options, currentOptions(original)),
          selected,
        ]),
      ]
        .filter((option) => option !== "")
        .map((option) => ({ value: option, label: option })),
    ];
    switch (type) {
      case "text":
      case "number":
        return (
          <form.AppField name="default">
            {(field) => <field.TextField {...label} autoComplete="off" />}
          </form.AppField>
        );
      case "textarea":
        return (
          <form.AppField name="default">
            {(field) => <field.TextareaField {...label} />}
          </form.AppField>
        );
      case "date":
        return (
          <form.AppField name="default">
            {(field) => <field.DateField {...label} />}
          </form.AppField>
        );
      case "select":
        return (
          <form.Subscribe selector={(state) => state.values.options}>
            {(options) => (
              <form.AppField name="default">
                {(field) => (
                  <field.SelectField
                    {...label}
                    options={defaultOptions(options, field.state.value)}
                  />
                )}
              </form.AppField>
            )}
          </form.Subscribe>
        );
      case "boolean":
        return (
          <form.AppField name="default">
            {(field) => (
              <field.SelectField
                {...label}
                options={[
                  { value: "", label: text.choose },
                  { value: "true", label: text.on },
                  { value: "false", label: text.off },
                ]}
              />
            )}
          </form.AppField>
        );
      case "datetime":
        return <FieldDescription>{text.datetimeDefault}</FieldDescription>;
      // 画像は既定値を持てない（ADR 0033 の論点 5）
      default:
        return null;
    }
  },
});
