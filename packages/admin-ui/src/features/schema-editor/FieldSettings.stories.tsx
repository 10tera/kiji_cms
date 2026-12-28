import type { FieldType } from "@kiji/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { useAppForm } from "@/shared/ui/form";
import { emptyFieldDraft } from "./field-draft";
import { FieldSettings } from "./FieldSettings";

function Example({ type }: { type: FieldType }) {
  const form = useAppForm({ defaultValues: emptyFieldDraft });
  return (
    <FieldSettings form={form} type={type} optionsHint="1 行に 1 つずつ" />
  );
}

const meta = {
  title: "features/schema-editor/FieldSettings",
  component: Example,
  args: { type: "text" },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Text: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText("最大文字数");
    await userEvent.type(input, "50");
    await expect(input).toHaveValue("50");
  },
};

export const NumberType: Story = {
  args: { type: "number" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("checkbox", { name: "整数だけにする" }),
    ).toBeVisible();
    await expect(canvas.getByLabelText("最小値")).toBeVisible();
    await expect(canvas.getByLabelText("最大値")).toBeVisible();
  },
};

export const SelectType: Story = {
  args: { type: "select" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByLabelText("選択肢"),
    ).toHaveAccessibleDescription("1 行に 1 つずつ");
  },
};

// 設定のない種類では、欄を出さない
export const NoSettings: Story = {
  args: { type: "image" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("textbox")).toBeNull();
  },
};
