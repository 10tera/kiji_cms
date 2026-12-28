import type { Field, FieldType } from "@kiji/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, fn, userEvent, within } from "storybook/test";
import { NetworkError } from "@/shared/lib/api-error";
import { useAppForm } from "@/shared/ui/form";
import { emptyFieldDraft, toFieldDraft } from "./field-draft";
import { RequiredSettings } from "./RequiredSettings";
import type { TimeZoneState } from "./time-zone";

const common = {
  id: "field",
  label: "項目",
  description: "",
  required: true,
} as const;

function Example({
  type,
  original,
  timeZone = { status: "loading" },
}: {
  type: FieldType;
  original?: Field;
  timeZone?: TimeZoneState;
}) {
  const form = useAppForm({
    defaultValues: original ? toFieldDraft(original) : emptyFieldDraft,
  });
  return (
    <RequiredSettings
      form={form}
      type={type}
      original={original}
      timeZone={timeZone}
    />
  );
}

const meta = {
  title: "features/schema-editor/RequiredSettings",
  component: Example,
  args: { type: "text" },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

// 必須にしたときだけ、既定値の欄を出す
export const Optional: Story = {
  args: { original: { ...common, type: "text", required: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const required = canvas.getByRole("checkbox", { name: "必須にする" });
    await expect(required).toHaveAccessibleDescription(
      "値がない公開中の記事があると、必須にできません。",
    );
    await expect(canvas.queryByLabelText("既定値")).toBeNull();
    await userEvent.click(required);
    await expect(canvas.getByLabelText("既定値")).toHaveAccessibleDescription(
      /変えるとサイトの表示もすぐに変わります。/,
    );
  },
};

// 既定値がなくなると、値がない記事の表示が変わることを伝える
export const LosesDefault: Story = {
  args: { original: { ...common, type: "text", default: "無題" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const required = canvas.getByRole("checkbox", { name: "必須にする" });
    await expect(required).toHaveAccessibleDescription("");
    await userEvent.click(required);
    await expect(required).toHaveAccessibleDescription(
      /任意にすると、既定値はなくなります。/,
    );
  },
};

// 画像は必須にできるが、既定値は持てない
export const Image: Story = {
  args: { type: "image", original: { ...common, type: "image" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("checkbox")).toBeChecked();
    await expect(canvas.queryByText("既定値")).toBeNull();
  },
};

const newYork = { status: "ready", timeZone: "America/New_York" } as const;

// 日時の既定値は、CMS のタイムゾーンで入力する
export const DateTime: Story = {
  args: {
    type: "datetime",
    original: {
      ...common,
      type: "datetime",
      default: "2026-12-24T17:00:30.000Z",
    },
    timeZone: newYork,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText("既定値");
    await expect(input).toHaveValue("2026-12-24T12:00");
    await expect(input).toHaveAccessibleDescription(
      /変えるとサイトの表示もすぐに変わります。 タイムゾーン: America\/New_York/,
    );
    // 2 回ある時刻は、どちらかを選ぶ
    await fireEvent.change(input, { target: { value: "2026-11-01T01:30" } });
    await userEvent.click(
      canvas.getByRole("radio", { name: "2 回目（UTC-05:00）" }),
    );
    await expect(
      canvas.getByRole("radio", { name: "2 回目（UTC-05:00）" }),
    ).toBeChecked();

    const required = canvas.getByRole("checkbox", { name: "必須にする" });
    await userEvent.click(required);
    await expect(required).toHaveAccessibleDescription(
      /任意にすると、既定値はなくなります。/,
    );
    await expect(canvas.queryByLabelText("既定値")).toBeNull();
  },
};

export const OptionalDateTime: Story = {
  args: {
    type: "datetime",
    original: { ...common, type: "datetime", required: false },
    timeZone: newYork,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const required = canvas.getByRole("checkbox", { name: "必須にする" });
    await expect(required).toHaveAccessibleDescription(
      "値がない公開中の記事があると、必須にできません。",
    );
    await userEvent.click(required);
    await expect(canvas.getByLabelText("既定値")).toHaveValue("");
  },
};

export const LoadingTimeZone: Story = {
  args: { type: "datetime", original: { ...common, type: "datetime" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("タイムゾーンを読み込んでいます…"),
    ).toBeVisible();
    await expect(canvas.queryByLabelText("既定値")).toBeNull();
  },
};

const onRetry = fn();

// 任意から必須にするときは、読めるまで保存できないことを伝える
export const TimeZoneFailedToRequire: Story = {
  args: {
    type: "datetime",
    original: { ...common, type: "datetime", required: false },
    timeZone: { status: "failed", error: new Error("x"), onRetry: () => {} },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("checkbox", { name: "必須にする" }));
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      /読み込めるまで、必須にして保存することはできません。/,
    );
  },
};

// ずれた日時を見せないように、欄を出さない
export const TimeZoneFailed: Story = {
  args: {
    type: "datetime",
    original: { ...common, type: "datetime" },
    timeZone: {
      status: "failed",
      error: new NetworkError(new Error("x")),
      onRetry,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      /既定値を変えられません。.*通信できませんでした。/,
    );
    await expect(canvas.queryByLabelText("既定値")).toBeNull();
    await userEvent.click(
      canvas.getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(onRetry).toHaveBeenCalledOnce();
  },
};

// 追加するときの画像。既定値を持てないので、別の案内にする
export const NewImage: Story = {
  args: { type: "image" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("checkbox", { name: "必須にする" }),
    ).toHaveAccessibleDescription(
      "公開中の記事があると、必須では追加できません。",
    );
  },
};
