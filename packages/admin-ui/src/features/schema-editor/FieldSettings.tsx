import type { FieldType } from "@kiji/core";
import { useMessages } from "@/shared/lib/i18n";
import { withForm } from "@/shared/ui/form";
import { emptyFieldDraft } from "./field-draft";
import { messages } from "./messages";

const props: {
  type: FieldType;
  /** 選択肢の欄の説明 */
  optionsHint: string;
} = { type: "text", optionsHint: "" };

/** 種類ごとの設定の欄。設定のない種類では何も出さない。追加と編集のダイアログで使う */
export const FieldSettings = withForm({
  defaultValues: emptyFieldDraft,
  props,
  render: function FieldSettings({ form, type, optionsHint }) {
    const text = useMessages(messages).add;
    switch (type) {
      case "text":
      case "textarea":
        return (
          <form.AppField name="maxLength">
            {(field) => (
              <field.TextField
                label={text.maxLength}
                description={text.limitHint}
                inputMode="numeric"
                autoComplete="off"
              />
            )}
          </form.AppField>
        );
      case "number":
        return (
          <>
            <form.AppField name="integer">
              {(field) => <field.CheckboxField label={text.integer} />}
            </form.AppField>
            <form.AppField name="min">
              {(field) => (
                <field.TextField
                  label={text.min}
                  description={text.limitHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
            <form.AppField name="max">
              {(field) => (
                <field.TextField
                  label={text.max}
                  description={text.limitHint}
                  autoComplete="off"
                />
              )}
            </form.AppField>
          </>
        );
      case "select":
        return (
          <form.AppField name="options">
            {(field) => (
              <field.TextareaField
                label={text.options}
                description={optionsHint}
              />
            )}
          </form.AppField>
        );
      default:
        return null;
    }
  },
});
