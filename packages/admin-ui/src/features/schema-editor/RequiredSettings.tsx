import type { Field, FieldType } from "@kiji/core";
import { errorMessage } from "@/shared/lib/error-message";
import { fieldErrorView } from "@/shared/lib/field-error";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { toLocalDateTime } from "@/shared/lib/local-date-time";
import { messages as sharedMessages } from "@/shared/lib/messages";
import { Button } from "@/shared/ui/button";
import { DateTimeField } from "@/shared/ui/date-time-field";
import { withForm } from "@/shared/ui/form";
import { LoadingMessage } from "@/shared/ui/loading-message";
import { currentOptions, emptyFieldDraft } from "./field-draft";
import { messages } from "./messages";
import { parseOptions } from "./select-options";
import type { TimeZoneState } from "./time-zone";

const props: {
  type: FieldType;
  /** 今の定義。追加するときは undefined */
  original: Field | undefined;
  /** 日時の既定値の入力に使う。ほかの種類では使わない */
  timeZone: TimeZoneState;
} = { type: "text", original: undefined, timeZone: { status: "loading" } };

/** 必須かどうかと、必須のときの既定値の欄（ADR 0033） */
export const RequiredSettings = withForm({
  defaultValues: emptyFieldDraft,
  props,
  render: function RequiredSettings({ form, type, original, timeZone }) {
    const { add, required: text } = useMessages(messages);
    const wasRequired = original?.required ?? false;
    const hadDefault =
      original !== undefined &&
      "default" in original &&
      original.default !== undefined;
    /** 今の定義から変えると起きること */
    const hint = (required: boolean) => {
      if (!original) {
        return type === "image" ? add.requiredImageHint : add.requiredHint;
      }
      if (!wasRequired) {
        return text.hint;
      }
      return !required && hadDefault ? text.defaultLost : undefined;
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
              <DefaultSetting
                form={form}
                type={type}
                original={original}
                timeZone={timeZone}
              />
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
  render: function DefaultSetting({ form, type, original, timeZone }) {
    const { add, required: text } = useMessages(messages);
    const label = {
      label: text.default,
      description: original ? text.defaultHint : add.defaultHint,
    };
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
        return (
          <DefaultDateTime form={form} original={original} state={timeZone} />
        );
      // 画像は既定値を持てない（ADR 0033 の論点 5）
      default:
        return null;
    }
  },
});

const dateTimeProps: {
  original: Field | undefined;
  state: TimeZoneState;
} = { original: undefined, state: { status: "loading" } };

const DefaultDateTime = withForm({
  defaultValues: emptyFieldDraft,
  props: dateTimeProps,
  render: function DefaultDateTime({ form, original, state }) {
    const text = useMessages(messages);
    const { timeZoneHint } = useMessages(sharedMessages).dateTime;
    if (state.status === "loading") {
      return (
        <div className="text-sm">
          <LoadingMessage />
        </div>
      );
    }
    // ずれた日時を見せたり保存したりしないように、タイムゾーンが分かるまで欄を出さない
    if (state.status === "failed") {
      return (
        <div role="alert" className="grid justify-items-start gap-2 text-sm">
          <p>
            {original?.required
              ? text.required.timeZoneFailed
              : original
                ? text.required.timeZoneFailedToRequire
                : text.add.timeZoneFailed}
          </p>
          <p>{errorMessage(state.error)}</p>
          <Button variant="outline" size="sm" onClick={state.onRetry}>
            {text.retry}
          </Button>
        </div>
      );
    }
    const { timeZone } = state;
    const saved = original?.type === "datetime" ? original.default : undefined;
    const initial =
      saved === undefined
        ? { local: "", occurrence: null }
        : toLocalDateTime(saved, timeZone);
    return (
      <form.AppField name="defaultDateTime">
        {(field) => (
          <DateTimeField
            name={field.name}
            label={text.required.default}
            description={`${original ? text.required.defaultHint : text.add.defaultHint} ${formatMessage(timeZoneHint, { timeZone })}`}
            timeZone={timeZone}
            value={field.state.value ?? initial}
            onChange={(value) => field.handleChange({ ...value, timeZone })}
            onBlur={field.handleBlur}
            error={fieldErrorView(field.state.meta)}
          />
        )}
      </form.AppField>
    );
  },
});
