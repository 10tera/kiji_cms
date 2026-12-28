import type { Field, FieldType } from "@kiji/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { useAppForm } from "@/shared/ui/form";
import { emptyFieldDraft, toFieldDraft } from "./field-draft";
import { RequiredSettings } from "./RequiredSettings";

const common = {
  id: "field",
  label: "項目",
  description: "",
  required: true,
} as const;

function Example({ type, original }: { type: FieldType; original?: Field }) {
  const form = useAppForm({
    defaultValues: original ? toFieldDraft(original) : emptyFieldDraft,
  });
  return <RequiredSettings form={form} type={type} original={original} />;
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

export const OptionalDateTime: Story = {
  args: { type: "datetime" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("checkbox")).toBeNull();
    await expect(
      canvas.getByText("日時のフィールドは、今はまだ必須にできません。"),
    ).toBeVisible();
  },
};

// API で必須にした日時は、任意に戻せる
export const RequiredDateTime: Story = {
  args: { type: "datetime", original: { ...common, type: "datetime" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("日時の既定値は、今はまだここでは変えられません。"),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: "必須にする" }));
    await expect(canvas.getByRole("checkbox")).not.toBeChecked();
    await expect(canvas.getByRole("checkbox")).toHaveAccessibleDescription(
      "任意にして保存すると、今はまだこの画面では必須に戻せません。",
    );
  },
};
